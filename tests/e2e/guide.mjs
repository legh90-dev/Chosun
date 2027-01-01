/**
 * 게임 가이드를 열고, 찾고, 돌아와 본다(인터넷 없는 시험용 빌드 dist-town).
 * 사용법: npm run test:guide            전체
 *         node tests/e2e/guide.mjs flow  한 묶음만
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const PARTS = ['flow', 'tips', '568x320', '844x390', '390x844', '800x1280', '1280x800', '1366x768'];
const part = process.argv[2];
if (!part) {
  const queue = [...PARTS];
  const bad = [];
  const worker = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) if (await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('close', done))) bad.push(name);
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(bad.length ? `실패한 묶음: ${bad.join(', ')}` : '모두 통과');
  process.exit(bad.length ? 1 : 0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = 'test-output';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
const port = 4430 + PARTS.indexOf(part);
const server = await preview({ build: { outDir: 'dist-town' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const G = '#guide';

async function open(width, height, touch, { tips = false } = {}) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (!tips) await page.addInitScript(() => localStorage.setItem('chosun-rpg-tips', JSON.stringify(['welcome', 'character', 'skill', 'bag', 'shop', 'zone', 'forge', 'storage', 'pedlar', 'world'])));
  await page.goto(`http://127.0.0.1:${port}/?debug`);
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await page.waitForSelector('#select .stage', { timeout: 30000 });
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
  if (!(await at('name').count())) await at('new').click();
  await at('class-archer').click();
  await at('name').fill('길손');
  await at('make').click();
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI') && !window.__game.scene.getScene('Game').traveling, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  return page;
}
const state = (page) => page.evaluate(() => {
  const s = window.__game.scene.getScene('Game');
  const ui = window.__game.scene.getScene('UI');
  return { paused: s.paused, guide: ui.guide.isOpen, menu: ui.menu.isOpen, world: ui.worldMap.isOpen, auto: s.world.autoHunt.enabled, zone: s.world.zone?.id, gold: s.world.player.gold, exp: s.world.player.exp };
});
/** 화면의 가이드 단추 자리. 휴대폰에서 접혀 있으면 메뉴 단추를 먼저 누른다 */
const tapGuide = async (page, touch) => {
  const spot = (more) => page.evaluate((m) => {
    const ui = window.__game.scene.getScene('UI');
    const b = m ? ui.more : ui.topButtons.find((o) => o.image.name === 'uiMenuGuide');
    const box = window.__game.canvas.getBoundingClientRect();
    const z = (ui.cameras.main.zoom * box.width) / window.__game.scale.width;
    return { x: box.left + b.image.x * z, y: box.top + b.image.y * z, shown: b.image.visible, size: b.reach * 2 * z };
  }, more);
  const hit = async (p) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  let at = await spot(false);
  const folded = !at.shown;
  if (folded) {
    await hit(await spot(true));
    await page.waitForFunction(() => window.__game.scene.getScene('UI').topButtons[0].image.visible);
    at = await spot(false);
  }
  await hit(at);
  await page.waitForSelector(`${G}.open`, { timeout: 5000 });
  return { ...at, folded };
};
const id = (page, name) => page.locator(`${G} [data-id="${name}"]`);

try {
  if (part === 'flow') {
    const page = await open(1280, 800, false);
    await page.keyboard.press('h');
    await page.waitForSelector(`${G}.open`);
    check('H 키로 열린다', (await state(page)).guide);
    check('여는 동안 게임이 멈춘다', (await state(page)).paused);
    check('갈래 아홉이 모두 보인다', (await page.locator(`${G} nav button`).count()) === 9);
    for (const c of ['start', 'battle', 'gear', 'forge', 'grade', 'art', 'goods', 'map', 'word']) {
      await id(page, `guide-${c}`).click();
      const n = await page.locator(`${G} .list button`).count();
      for (let i = 0; i < n; i++) {
        await page.locator(`${G} .list button`).nth(i).click();
        const bad = await page.evaluate(() => {
          const a = document.querySelector('#guide article');
          const wide = a.scrollWidth > a.clientWidth + 1;
          const text = a.textContent.length < 30;
          const img = [...a.querySelectorAll('img')].some((m) => !m.getAttribute('src'));
          return wide || text || img ? `${a.querySelector('h2').textContent} ${wide} ${text} ${img}` : '';
        });
        if (bad) check('글이 온전하다', false, bad);
      }
      check(`${c}: 글 ${n}개를 모두 펼쳤다`, n > 0);
    }
    await id(page, 'guide-find').fill('이무기');
    check('찾기: 본문의 말로 찾는다', (await page.locator(`${G} .list button`).count()) > 0 && (await id(page, 'guide-count').textContent()).includes('이무기'));
    await id(page, 'guide-find').pressSequentially('ihq');
    check('글자를 적는 동안 단축키가 눌리지 않는다', await state(page).then((s) => s.guide && !s.menu && !s.auto));
    check('없는 말은 그렇다고 알린다', (await id(page, 'guide-count').textContent()).includes('맞는 글이 없습니다'));
    await id(page, 'guide-find').fill('강화 확률');
    await id(page, 'read-forge-rate').click();
    check('찾은 글을 편다', (await id(page, 'guide-title').textContent()) === '강화 확률과 비용');
    await page.locator(`${G} .terms button`, { hasText: '운철 조각' }).click();
    check('낱말을 누르면 뜻이 나온다', (await id(page, 'guide-meaning').textContent()).includes('강화할 때'));
    await page.keyboard.press('Escape');
    check('Esc: 먼저 찾기를 지운다', (await state(page)).guide && (await id(page, 'guide-find').inputValue()) === '');
    await page.keyboard.press('Escape');
    check('Esc: 다음에 닫힌다', await state(page).then((s) => !s.guide && !s.paused));
    // 메뉴 위에서 열면 메뉴로 돌아온다.
    await page.keyboard.press('t');
    await page.waitForSelector('#menu.open');
    await page.locator('#menu [data-id="help"]').click();
    check('메뉴의 물음표가 그 화면의 글을 편다', (await id(page, 'guide-title').textContent()) === '익히고 장착하기');
    await id(page, 'guide-close').click();
    check('닫으면 보던 메뉴로 돌아온다', await state(page).then((s) => !s.guide && s.menu && !s.paused));
    await page.keyboard.press('Escape');
    // 팔도 지도 위에서
    await page.evaluate(() => void window.__game.scene.getScene('Game').travel('forest'));
    await page.waitForFunction(() => { const s = window.__game.scene.getScene('Game'); return s.world.zone?.id === 'forest' && !s.traveling && !window.__game.scene.getScene('UI').curtain.visible; }, null, { timeout: 30000 });
    await page.keyboard.press('b');
    await page.locator('#world-map [data-id="world-help"]').click();
    check('지도의 물음표가 이동 글을 편다', (await id(page, 'guide-title').textContent()) === '팔도 지도에서 바로 이동');
    await id(page, 'guide-close').click();
    check('닫으면 지도로 돌아오고 게임은 멈춘 그대로다', await state(page).then((s) => !s.guide && s.world && s.paused));
    await page.keyboard.press('Escape');
    // 자동사냥에 영향이 없다.
    await page.keyboard.press('q');
    const before = await state(page);
    await page.keyboard.press('h');
    await page.waitForTimeout(600);
    const during = await state(page);
    await page.keyboard.press('h');
    await page.waitForTimeout(300);
    const after = await state(page);
    check('자동사냥 중에 보고 닫아도 사냥이 이어진다', before.auto && during.auto && during.paused && after.auto && !after.paused && !after.guide);
    await page.evaluate(() => { const ui = window.__game.scene.getScene('UI'); ui.openGuide(); ui.goBack(); });
    check('뒤로가기로 닫힌다', !(await state(page)).guide);
  } else if (part === 'tips') {
    const page = await open(1280, 800, true, { tips: true });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('chosun-rpg-tips') ?? '[]').includes('welcome'), null, { timeout: 8000 });
    check('처음 시작하면 가이드를 알린다', true);
    for (const [key, name] of [['i', 'bag'], ['p', 'shop'], ['t', 'skill'], ['c', 'character'], ['m', 'zone']]) {
      await page.keyboard.press(key);
      await page.waitForSelector('#menu.open');
      check(`${name}: 처음에는 한 줄 안내가 보인다`, await page.locator('#menu .first-tip').isVisible());
      await page.waitForTimeout(600);
      check(`${name}: 다시 그려도 남아 있다`, await page.locator('#menu .first-tip').isVisible());
      if (name === 'bag') {
        await page.screenshot({ path: `${OUT}/guide-tip.png` });
        await page.locator('#menu [data-id="tip-more"]').tap();
        check('자세히를 누르면 글이 열린다', (await id(page, 'guide-title').textContent()) === '착용하고 벗기');
        await id(page, 'guide-close').tap();
      }
      await page.locator('#menu [data-id="tip-ok"]').tap();
      check(`${name}: 확인을 누르면 사라진다`, !(await page.locator('#menu .first-tip').count()));
      await page.keyboard.press('Escape');
      await page.keyboard.press(key);
      check(`${name}: 다음부터는 나오지 않는다`, !(await page.locator('#menu .first-tip').count()));
      await page.keyboard.press('Escape');
    }
  } else {
    const [width, height] = part.split('x').map(Number);
    const touch = width !== 1366;
    const page = await open(width, height, touch);
    const hit = async (l) => (touch ? l.tap() : l.click());
    const button = await tapGuide(page, touch);
    check('화면의 단추로 열린다', true, button.folded ? '메뉴 단추 안' : '바로 보임');
    check('단추가 손가락에 알맞다', !touch || button.size >= 40, `${button.size.toFixed(0)}px`);
    const sizes = (what) => page.evaluate((w) => {
      const seen = [...document.querySelectorAll('#guide button, #guide input')].map((b) => [b, b.getBoundingClientRect()]).filter(([, r]) => r.width > 0);
      const out = seen.filter(([, r]) => r.right > innerWidth + 1 || r.left < -1).map(([b]) => b.textContent);
      const small = seen.filter(([, r]) => r.height < 39.5 || r.width < 39.5).map(([b, r]) => `${b.textContent || b.tagName} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
      const cut = [...document.querySelectorAll('#guide nav span, #guide h2, #guide header b')].filter((e) => e.getBoundingClientRect().width > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
      const a = document.querySelector('#guide article');
      return { w, out, small, cut, wide: a.scrollWidth - a.clientWidth, font: Math.min(...[...document.querySelectorAll('#guide p, #guide td, #guide li, #guide small, #guide th')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => parseFloat(getComputedStyle(e).fontSize))) };
    }, what);
    const sound = (r) => check(`${r.w}: 넘치거나 작은 단추, 잘린 글자가 없다`, !r.out.length && !r.small.length && !r.cut.length && r.wide <= 1 && r.font >= 11.5, JSON.stringify(r));
    sound(await sizes('목록'));
    await page.screenshot({ path: `${OUT}/guide-${part}-list.png` });
    for (const [c, a] of [['forge', 'forge-rate'], ['grade', 'grade-unique'], ['art', 'art-stage'], ['map', 'ride'], ['map', 'zone-hellgate'], ['start', 'controls']]) {
      if (await id(page, 'guide-back').count()) await hit(id(page, 'guide-back'));
      await hit(id(page, `guide-${c}`));
      await hit(id(page, `read-${a}`));
      sound(await sizes(a));
      if (['forge-rate', 'zone-hellgate'].includes(a)) await page.screenshot({ path: `${OUT}/guide-${part}-${a}.png` });
    }
    const reading = await id(page, 'guide-back').count();
    await page.evaluate(() => window.__game.scene.getScene('UI').goBack());
    if (reading) {
      check('뒤로가기: 글에서 목록으로', (await state(page)).guide && !(await page.locator(`${G}.reading`).count()));
      await page.evaluate(() => window.__game.scene.getScene('UI').goBack());
    }
    check('뒤로가기: 목록에서 게임으로', await state(page).then((s) => !s.guide && !s.paused));
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/guide-${part}-hud.png` });
  }
} catch (e) {
  check('끝까지 진행했다', false, String(e).slice(0, 400));
}
check('오류가 없다', errors.length === 0, errors.slice(0, 3).join(' / '));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
