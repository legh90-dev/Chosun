/**
 * 첫 화면(캐릭터 선택, 만들기, 로그인, 가입)이 휴대폰, 태블릿, PC의 가로와 세로에 맞는지 본다. 브라우저 크기를 흉내 낼 뿐 실제 기기는 아니다.
 * 사용법: npm run test:front
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
const PORT = 4292, HOME = `http://127.0.0.1:${PORT}/`;
const server = await preview({ build: { outDir: 'dist-preview' }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
let failed = 0;
const saves = JSON.parse(readFileSync(new URL('../fixtures/save-0.8.0.json', import.meta.url), 'utf8'));
// 갤럭시 탭 S10 FE의 화면(2304×1440)을 배율 2로 본 크기에서 주소창을 뺀 값에 맞춘다
const SIZES = {
  phone: [844, 390, true], 'phone-small': [667, 375, true], 'phone-tall': [390, 844, true],
  tablet: [1152, 660, true], 'tablet-tall': [720, 1090, true], pc: [1366, 768, false], 'pc-wide': [1920, 1080, false],
};

async function run(name, [width, height, touch]) {
  const check = (what, ok, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  [${name}] ${what}${detail && !ok ? `  (${detail})` : ''}`);
  };
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const bad = [];
  page.on('pageerror', (e) => bad.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
  await page.addInitScript((d) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); } }, saves);
  const at = (id) => page.locator(`[data-id="${id}"]`);
  const press = (id) => (touch ? at(id).tap() : at(id).click());
  const shot = (what) => page.screenshot({ path: `${OUT}/front-${name}-${what}.png` });
  /** 화면을 벗어나거나, 너무 작거나, 다른 것에 가려진 단추와 입력란 */
  const wrong = (selector) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.height < 32) return true;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !(top && (e.contains(top) || top.contains(e)));
  }).map((e) => `${e.dataset.id} ${JSON.stringify(e.getBoundingClientRect())}`), selector);
  try {
    await page.goto(`${HOME}?debug`);
    await page.waitForSelector('#select .stage', { timeout: 40000 });
    const stay = page.locator('#rotate-stay');
    if (await stay.isVisible()) await stay.tap();
    await page.waitForTimeout(500);
    let out = await wrong('#select .actions button, #select header button');
    check('아래 단추와 위 단추가 화면 안에 있고 가려지지 않는다', out.length === 0, out.join());
    check('자리가 다섯 개 보인다', (await page.locator('#select .entry').count()) === 5 && (await page.locator('#select .entry.empty').count()) === 3);
    const seen = async () => page.evaluate(() => { const i = document.querySelector('#select .figure img').getBoundingClientRect(); return { ok: i.left > -innerWidth * 0.08 && i.right < innerWidth + 1 && i.bottom <= innerHeight + 1 && i.top > -innerHeight * 0.05, i }; });
    check('일러스트의 머리와 발이 화면에서 잘리지 않는다', (await seen()).ok, JSON.stringify(await seen()));
    const start = await at('start').boundingBox();
    check('게임 시작이 가장 큰 단추이고 아래쪽에 있다', start.y > height * 0.7 && start.width >= (await at('delete').boundingBox()).width);
    const look = () => page.evaluate(() => [document.querySelector('#select .figure img').src, document.querySelector('#select .gc-back').style.backgroundImage].join());
    const one = await look();
    await shot('swordsman');
    await press('char-legacy');
    check('궁수를 고르면 일러스트와 배경이 함께 바뀐다', (await look()) !== one && (await at('picked-name').innerText()) === '궁수' && (await page.locator('#select .entry.on').count()) === 1);
    await page.waitForTimeout(400);
    await shot('archer');
    check('그림이 모두 불러와진다', await page.evaluate(async () => { const urls = [...document.querySelectorAll('#select .gc-back, #select .face')].map((e) => /url\("(.+?)"\)/.exec(e.style.backgroundImage)?.[1]).filter(Boolean); const load = (u) => { const i = new Image(); i.src = u; return i.decode().then(() => true, () => false); }; return urls.length > 2 && (await Promise.all(urls.map(load))).every(Boolean); }));

    // 지우기는 말을 직접 적어야 한다
    await press('delete');
    out = await wrong('#select .dialog button, #select .dialog input');
    check('지우기 전에 묻고, 묻는 창이 화면에 맞는다', out.length === 0 && (await at('dialog-ok').isVisible()), out.join());
    await press('dialog-ok');
    check('확인하는 말을 적지 않으면 지워지지 않는다', (await at('dialog-warn').innerText()).includes('삭제') && (await page.locator('#select [data-id^="char-"]').count()) === 2);
    await press('dialog-cancel');

    // 만들기
    if (name === 'pc') await at('empty-1').click();
    else await press('new');
    await page.waitForTimeout(150);
    out = await wrong('#select .actions button, #select [data-id="name"]');
    check('만들기 화면에서 이름 칸과 단추가 바로 보인다', out.length === 0, out.join());
    await press('class-archer');
    await shot('make');
    await press('make');
    check('이름이 없으면 까닭을 알린다', (await at('name-warn').innerText()).includes('2~10자'));

    // 글자판이 올라온 것을 흉내 낸다. 화면 크기는 그대로이고 보이는 곳만 줄어든다.
    if (touch) {
      const keyboard = async (left) => page.evaluate((h) => {
        const v = window.visualViewport;
        Object.defineProperty(v, 'height', { configurable: true, get: () => h ?? innerHeight });
        v.dispatchEvent(new Event('resize'));
      }, left);
      const left = Math.round(height * (width > height ? 0.48 : 0.6));
      await at('name').focus();
      await keyboard(left);
      const box = await at('name').boundingBox(), make = await at('make').boundingBox();
      check('글자판이 올라와도 이름 칸과 만들기가 보인다', box.y >= 0 && box.y + box.height <= left + 1 && make.y + make.height <= left + 1, JSON.stringify([left, box, make]));
      await shot('make-keyboard');
      await keyboard(null);
      check('글자판이 내려가면 처음 크기로 돌아온다', await page.evaluate(() => Math.abs(document.querySelector('#select').getBoundingClientRect().height - innerHeight) < 1));
      await press('preview-login');
      await at('login-password').focus();
      await keyboard(left);
      const field = await at('login-password').boundingBox();
      check('글자판이 올라와도 적던 비밀번호 칸이 보인다', field.y >= 0 && field.y + field.height <= left + 1, JSON.stringify([left, field]));
      await shot('login-keyboard');
      await keyboard(null);
      await press('trial-close');
    }
    // 로그인과 가입
    await press('preview-login');
    await shot('login');
    out = await wrong('#login form input, #login form button');
    check('로그인의 입력란과 단추가 화면 안에 있다', out.length === 0, out.join());
    check('지원하지 않는 비밀번호 찾기나 이메일을 있는 것처럼 보이지 않는다', (await page.locator('#login').innerText()).includes('비밀번호 찾기는 아직 없습니다') && !(await page.locator('#login').innerText()).includes('이메일'));
    await press('login-other');
    await shot('join');
    out = await wrong('#login form input, #login form button');
    check('가입의 입력란과 단추가 화면 안에 있다', out.length === 0, out.join());
    await press('login-terms');
    out = await wrong('[data-id="terms-close"]');
    check('안내 창이 열리고 닫힌다', out.length === 0 && (await at('terms').innerText()).includes('이용 안내'), out.join());
    await press('terms-close');
    await press('login-other');
    check('취소하면 로그인으로 돌아온다', (await page.locator('#login input').count()) === 2);
    await press('trial-close');
    await press('cancel');
    await press('start');
    check('게임 시작을 누르면 게임으로 들어간다', await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 60000 }).then(() => true, () => false));
    check('게임에 들어가면 첫 화면이 남지 않는다', (await page.locator('#select, #login').count()) === 0);
    check('오류와 없는 파일이 없다', bad.length === 0, bad.slice(0, 3).join(' | '));
  } catch (e) {
    await shot('fail').catch(() => undefined);
    check('끝까지 실행한다', false, String(e).slice(0, 400));
  }
  await page.close();
}

// 메신저처럼 스크립트를 실행하지 않고 읽는다
const html = await (await fetch(HOME)).text();
const image = await fetch(`${HOME}og.png`);
const og = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
const shared = og?.startsWith('https://') && image.status === 200 && image.headers.get('content-type') === 'image/png';
if (!shared) failed++;
console.log(`${shared ? 'PASS' : 'FAIL'}  공유 미리보기의 태그가 HTML에 그대로 있고 그림 파일이 빌드에 들어 있다`);
const queue = Object.entries(SIZES);
await Promise.all([0, 1, 2].map(async () => { for (let next = queue.shift(); next; next = queue.shift()) await run(...next); }));
await browser.close();
await server.close();
console.log(failed ? `실패 ${failed}` : '모두 통과');
process.exit(failed ? 1 : 0);
