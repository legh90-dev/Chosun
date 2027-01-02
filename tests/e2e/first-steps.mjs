/**
 * 첫걸음 안내를 처음부터 끝까지 실제로 해 보고, 화면마다 쪽지가 조작을 가리지 않는지 본다(dist-town).
 * 사용법: npm run test:first-steps             전체
 *         node tests/e2e/first-steps.mjs play  한 묶음만
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const PARTS = ['play', 'stop', '568x320', '640x360', '844x390', '390x844', '800x1280', '1280x800', '1366x768', '915x412', '1440x900', '1280x720', '1920x1080'];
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
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${part}] ${name}${detail ? `  (${detail})` : ''}`);
};
const port = 4480 + PARTS.indexOf(part);
const server = await preview({ build: { outDir: 'dist-town' }, preview: { port, host: '127.0.0.1', strictPort: true } });
const browser = await chromium.launch();
const errors = [];
const at = (page, id) => page.locator(`#select [data-id="${id}"]`);
const note = (page, id) => page.locator(`#step-note [data-id="step-${id}"]`);
const title = (page) => page.evaluate(() => document.querySelector('#step-note.open b')?.textContent ?? '');
const shows = (page, text) => page.waitForFunction((t) => (document.querySelector('#step-note.open b')?.textContent ?? '').includes(t), text, { timeout: 15000 }).then(() => true, () => false);
const gone = (page) => page.waitForFunction(() => !document.querySelector('#step-note.open'), null, { timeout: 5000 }).then(() => true, () => false);

async function make(page, name, classId) {
  if (!(await at(page, 'name').count())) await at(page, 'new').click();
  await at(page, `class-${classId}`).click();
  await at(page, 'name').fill(name);
  await at(page, 'make').click();
}
async function enter(page) {
  await at(page, 'start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI') && !window.__game.scene.getScene('Game').traveling, null, { timeout: 30000 });
}
async function open(width, height, touch, classId = 'archer') {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // 쪽지가 떴다 사라진 일을 처음부터 적는다
  await page.addInitScript(() => {
    window.opens = 0;
    let was = false;
    new MutationObserver(() => { const now = !!document.querySelector('#step-note.open'); if (now && !was) window.opens++; was = now; }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  // 한 줄 알림이 쪽지나 화면의 다른 것과 겹친 일과, 떠 있는 동안 옮겨 다닌 자리를 매 장면 적는다
  await page.addInitScript(() => {
    window.toastHits = (extra = []) => {
      const ui = window.__game?.scene.getScene('UI'), m = ui?.message, el = document.querySelector('#step-note.open');
      if (!m || m.alpha < 0.05) return null;
      const canvas = window.__game.canvas.getBoundingClientRect(), z = (ui.cameras.main.zoom * canvas.width) / window.__game.scale.width;
      const g = m.getBounds(), box = { l: canvas.left + g.left * z, t: canvas.top + g.top * z, r: canvas.left + g.right * z, b: canvas.top + g.bottom * z };
      const over = (o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t;
      const seen = (o) => { const q = o.getBounds(); return { l: canvas.left + q.left * z, t: canvas.top + q.top * z, r: canvas.left + q.right * z, b: canvas.top + q.bottom * z }; };
      const hits = [];
      if (el) { const q = el.getBoundingClientRect(); if (over({ l: q.left, t: q.top, r: q.right, b: q.bottom })) hits.push('쪽지'); }
      const map = ui.miniMap;
      if (over(seen({ getBounds: () => ({ left: map.x - map.halfWidth, right: map.x + map.halfWidth, top: map.y - map.halfHeight, bottom: map.y + map.halfHeight }) }))) hits.push('미니맵');
      for (const [name, o] of [['지역 이름', ui.zoneName], ['경험치 배율', ui.expRate], ...extra.map((n) => [n, ui.loot.rows[n].title])]) if (over(seen(o))) hits.push(String(name));
      for (const b of [ui.attackButton, ui.skillButton, ui.autoButton, ...ui.slotButtons, ...ui.potionButtons.map((p) => p.button), ui.more, ...ui.menuButtons, ...ui.topButtons]) if (b.image.visible && over({ l: canvas.left + (b.image.x - b.radius) * z, r: canvas.left + (b.image.x + b.radius) * z, t: canvas.top + (b.image.y - b.radius) * z, b: canvas.top + (b.image.y + b.radius) * z })) hits.push(b.image.name || '단추');
      if (box.l < 0 || box.t < 0 || box.r > innerWidth || box.b > innerHeight) hits.push('화면 밖');
      // 글자가 실제로 그려진 곳과 쪽지의 사이. 위아래와 옆 가운데 먼 쪽이다
      const d = m.canvas.getContext('2d').getImageData(0, 0, m.canvas.width, m.canvas.height).data, k = m.scaleY * z;
      let [left, first] = [Infinity, -1];
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const px = (i - 3) / 4, x = px % m.canvas.width; if (first < 0) first = Math.floor(px / m.canvas.width); if (x < left) left = x; }
      const q = el?.getBoundingClientRect();
      const gap = q ? Math.round(Math.max(box.t + first * k - q.bottom, box.l + left * k - q.right)) : Infinity;
      return { hits, gap, at: [box.l, box.t, box.r, box.b].map(Math.round), note: !!el, size: m.scaleY * 64 * z, home: Math.round(m.x) === Math.round(ui.messageAt.x) && Math.round(m.y) === Math.round(ui.messageAt.y) };
    };
    window.welcome = { frames: 0, hits: [], places: [], together: 0 };
    const look = () => {
      const now = window.__game?.scene.getScene('UI')?.message?.text?.startsWith('처음이라면') && window.toastHits();
      if (now) { const w = window.welcome; w.frames++; w.together += now.note; if (now.note) w.gap = Math.min(w.gap ?? Infinity, now.gap); w.home = now.home; w.hits = [...new Set([...w.hits, ...now.hits])]; if (!w.places.includes(now.at.join())) w.places.push(now.at.join()); }
      requestAnimationFrame(look);
    };
    look();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug`);
  await page.waitForSelector('#select .stage', { timeout: 30000 });
  if (await page.locator('#rotate-stay').isVisible()) await page.locator('#rotate-stay').tap();
  await make(page, '길손', classId);
  await enter(page);
  return page;
}
const world = (page, run) => page.evaluate(run);

try {
  if (part === 'play') {
    const page = await open(1280, 800, false, 'swordsman');
    check('새 캐릭터로 들어가면 첫 일이 보인다', (await shows(page, '움직여 보기')) && (await title(page)).includes('1/6'));
    check('키보드로 하는 사람에게는 키를 알린다', (await page.locator('#step-note p').textContent()).includes('WASD'));
    const before = await world(page, () => { const { player } = window.__game.scene.getScene('Game').world; return JSON.stringify([player.gold, player.exp, player.level, player.inventory.items.filter(Boolean).length]); });
    await page.keyboard.down('d');
    check('걸으면 다음으로 넘어간다', await shows(page, '사냥터로 나가기'));
    await page.keyboard.up('d');
    check('마쳐도 골드, 경험치, 가방이 그대로다', before === await world(page, () => { const { player } = window.__game.scene.getScene('Game').world; return JSON.stringify([player.gold, player.exp, player.level, player.inventory.items.filter(Boolean).length]); }));
    // 문까지는 실제 길을 따라 걷지 않고 그 앞에 세운다. 문을 지나는 것은 게임이 한다.
    await world(page, () => { const { player, map } = window.__game.scene.getScene('Game').world; Object.assign(player.pos, map.town.gates.find((g) => !g.to).pos); });
    check('마을 문을 지나 사냥터로 나가면 넘어간다', await shows(page, '몬스터 한 마리 잡기'));
    await page.keyboard.press('q');
    check('몬스터를 잡으면 넘어간다', await page.waitForFunction(() => (document.querySelector('#step-note.open b')?.textContent ?? '').includes('무공 배워'), null, { timeout: 60000 }).then(() => true, () => false));
    await page.keyboard.press('q');
    await note(page, 'go').click();
    await page.waitForSelector('#menu.open');
    check('단추가 무공 창을 열고, 창이 있는 동안 쪽지는 숨는다', await gone(page));
    await page.locator('#menu [data-id="learn"]').click();
    await page.keyboard.press('Escape');
    check('배우기만 하고 끼우지 않으면 그대로다', await shows(page, '무공 배워'));
    await page.keyboard.press('t');
    const slot = page.locator('#menu [data-id="equip-0"]');
    check('무공 창에 끼우는 단추가 있다', await slot.isVisible());
    await slot.click();
    await page.keyboard.press('Escape');
    check('칸에 끼우면 넘어간다', await shows(page, '새 장비 끼우기'));
    await note(page, 'go').click();
    check('단추가 가방을 연다', await page.locator('#menu.open [data-id="tab-bag"].on').isVisible());
    await page.keyboard.press('Escape');
    await shows(page, '새 장비');
    await note(page, 'skip').click();
    check('넘기기는 그 일만 건너뛴다', await shows(page, '대장간 들르기'));
    await note(page, 'go').click();
    check('사냥터에서는 마을로 돌아가는 창을 연다', await page.locator('#menu [data-id="travel-town"]').isVisible());
    await page.locator('#menu [data-id="travel-town"]').click();
    await page.waitForFunction(() => window.__game.scene.getScene('Game').world.inTown && !window.__game.scene.getScene('Game').traveling, null, { timeout: 30000 });
    await shows(page, '대장간');
    await note(page, 'go').click();
    check('마을에서는 대장장이에게 걸어간다', await page.waitForFunction(() => window.__game.scene.getScene('Game').world.heading?.id === 'smith', null, { timeout: 5000 }).then(() => true, () => false));
    await world(page, () => window.__game.scene.getScene('UI').menu.open('forge'));
    await page.keyboard.press('Escape');
    check('강화 창을 열면 모두 마치고 쪽지가 사라진다', await gone(page));
    await page.reload();
    await page.waitForSelector('#select .stage');
    await enter(page);
    await page.waitForTimeout(800);
    check('마친 캐릭터로 다시 들어가면 나오지 않는다', (await title(page)) === '');
  } else if (part === 'stop') {
    const page = await open(1280, 800, true);
    await shows(page, '움직여');
    check('터치로 하는 사람에게는 조이스틱을 알린다', (await page.locator('#step-note p').textContent()).includes('조이스틱'));
    await note(page, 'stop').tap();
    check('그만 보기를 누르면 사라진다', await gone(page));
    await page.reload();
    await page.waitForSelector('#select .stage');
    await enter(page);
    await page.waitForTimeout(800);
    check('다시 들어가도 나오지 않는다', (await title(page)) === '');
    await page.evaluate(() => window.__game.scene.getScene('UI').openGuide('first-steps'));
    const on = page.locator('#guide [data-id="steps-on"]');
    check('가이드에 안내와 켜는 단추가 있다', await on.isVisible());
    await on.tap();
    check('누르면 가이드가 닫히고 처음부터 다시 나온다', await shows(page, '움직여 보기'));
    check('게임이 멈춘 채로 남지 않는다', await page.evaluate(() => !window.__game.scene.getScene('Game').paused));
    for (const [name, key] of [['메뉴', 'i'], ['마을 지도', 'n'], ['팔도 지도', 'b'], ['가이드', 'h']]) {
      await page.keyboard.press(key);
      const hid = await gone(page);
      await page.keyboard.press('Escape');
      check(`${name}을 여는 동안 숨고 닫으면 돌아온다`, hid && (await shows(page, '움직여')));
    }
  } else {
    const [width, height] = part.split('x').map(Number);
    const touch = !['1366x768', '1440x900', '1280x720', '1920x1080'].includes(part);
    const page = await open(width, height, touch);
    await shows(page, '움직여');
    await page.waitForTimeout(400);
    check('지역 이름이 사라진 뒤에 한 번만 뜨고 깜박이지 않는다', (await title(page)).includes('움직여') && (await page.evaluate(() => window.opens)) === 1, `${await page.evaluate(() => window.opens)}번`);
    // 처음 들어간 사람에게 저절로 뜨는 안내 문구. 쪽지와 함께 보이되 겹치지 않아야 한다.
    await page.waitForFunction(() => window.welcome.frames > 3 && !window.toastHits(), null, { timeout: 15000 }).catch(() => {});
    const met = await page.evaluate(() => window.welcome);
    const pc = !touch, roomy = ['1440x900', '1920x1080'].includes(part);
    if (pc) check('가이드 안내 문구의 글자가 쪽지와 15화소 넘게 떨어진다', met.gap > 15, `${met.gap}px`);
    if (roomy) check('넓은 PC에서는 가이드 안내 문구가 제자리에 있다', met.home);
    check('가이드 안내 문구가 쪽지와 함께 보인다', met.together > 3, `${met.together}장면`);
    check('가이드 안내 문구가 쪽지나 다른 것과 겹치지 않는다', met.hits.length === 0, met.hits.join(',') || met.places.join(' / '));
    check('가이드 안내 문구가 떠 있는 동안 옮겨 다니지 않는다', met.places.length === 1, met.places.join(' / '));
    // 글이 가장 길고 단추가 셋인 일에서도 본다.
    for (const step of ['움직여', '무공 배워', '대장간']) {
      while (!(await title(page)).includes(step)) { const was = await title(page); await note(page, 'skip').click(); await page.waitForFunction((t) => document.querySelector('#step-note.open b')?.textContent !== t, was); }
      const found = await page.evaluate(() => {
        const ui = window.__game.scene.getScene('UI');
        const game = window.__game.scene.getScene('Game');
        const canvas = window.__game.canvas.getBoundingClientRect();
        const z = (ui.cameras.main.zoom * canvas.width) / window.__game.scale.width;
        const box = document.querySelector('#step-note').getBoundingClientRect();
        const near = (x, y, r) => Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom)) < r;
        const shown = [ui.attackButton, ui.skillButton, ui.autoButton, ...ui.slotButtons, ...ui.potionButtons.map((b) => b.button), ui.potionSetup, ui.more, ...ui.menuButtons, ...ui.topButtons].filter((b) => b.image.visible);
        const covered = shown.filter((b) => near(canvas.left + b.image.x * z, canvas.top + b.image.y * z, b.radius * z)).map((b) => b.image.name);
        const stick = ui.joystick;
        const { base } = stick;
        if (base && near(canvas.left + base.x * z, canvas.top + base.y * z, stick.radius * z)) covered.push('조이스틱');
        const map = ui.miniMap;
        if (box.right > canvas.left + (map.x - map.halfWidth) * z && box.top < canvas.top + (map.y + map.halfHeight) * z) covered.push('미니맵');
        const body = game.playerView.sprite, cam = game.cameras.main, k = canvas.width / window.__game.scale.width;
        const foot = { x: canvas.left + (body.x - cam.worldView.x) * cam.zoom * k, y: canvas.top + (body.y - 40 - cam.worldView.y) * cam.zoom * k };
        if (near(foot.x, foot.y, 14)) covered.push('캐릭터');
        const buttons = [...document.querySelectorAll('#step-note button')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, cut: b.scrollWidth > b.clientWidth }; });
        return { covered, buttons, base: !!base, inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, box: [box.left, box.top, box.right, box.bottom].map(Math.round), loot: ui.loot.y * z >= box.bottom,
          through: document.elementFromPoint(box.left + 30, box.top + 10)?.tagName === 'CANVAS' };
      });
      check(`${step}: 화면 안에 있다`, found.inside, found.box.join(','));
      check(`${step}: 단추, 조이스틱, 미니맵, 캐릭터를 가리지 않는다`, found.base && found.covered.length === 0, found.covered.join(','));
      check(`${step}: 단추가 누를 만큼 크고 글이 잘리지 않는다`, found.buttons.every((b) => b.h >= 44 && !b.cut));
      check(`${step}: 전리품 알림이 쪽지 아래로 내려간다`, found.loot);
      check(`${step}: 글 위를 눌러도 게임이 받는다`, found.through);
      // 안내와 전리품 알림이 함께 떠 있어도 서로 겹치지 않는다. PC에서는 알림의 자리가 그대로다.
      const say = (text) => page.evaluate((m) => { const ui = window.__game.scene.getScene('UI'); for (let i = 0; i < 3; i++) ui.loot.add('[일반] 낡은 환도', '들개', '#ffffff'); ui.toast(m, '#c9e8bd'); return window.toastHits([0, 1, 2]); }, text);
      for (const text of ['처음이라면 메뉴 안의 가이드에서 조작과 사냥을 볼 수 있습니다', '첫걸음은 가이드의 게임 시작에서 다시 켤 수 있습니다', '골드가 모자랍니다']) {
        const now = await say(text);
        if (roomy) check(`${step}: '${text.slice(0, 8)}' 알림의 자리가 그대로이고 겹치지 않는다`, now.home && now.hits.length === 0, `${now.hits.join(',')} ${now.gap}px`);
        else if (pc) check(`${step}: '${text.slice(0, 8)}' 알림의 글자가 쪽지와 15화소 넘게 떨어지고 아무것과도 겹치지 않는다`, now.gap > 15 && now.hits.length === 0 && now.size >= 24, `${now.hits.join(',')} ${now.gap}px ${now.size.toFixed(1)}px`);
        else check(`${step}: '${text.slice(0, 8)}' 알림이 아무것과도 겹치지 않고 읽을 만하다`, now.note && now.hits.length === 0 && now.size >= 12, `${now.hits.join(',')} ${now.at.join()} ${now.size.toFixed(1)}px`);
      }
      if (step === '무공 배워') await page.screenshot({ path: `test-output/first-steps-${part}.png` });
    }
    if (touch) {
      // 알림이 떠 있는 채로 화면을 돌리고 되돌린다
      const again = () => page.evaluate(() => { window.__game.scene.getScene('UI').toast('처음이라면 메뉴 안의 가이드에서 조작과 사냥을 볼 수 있습니다', '#c9e8bd'); });
      for (const [w, h, name] of [[height, width, '돌려도'], [width, height, '되돌려도']]) {
        await again();
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(700);
        // 세로에서는 가로로 돌리라는 안내가 덮을 수 있다
        if (await page.locator('#rotate-stay').isVisible()) { await page.locator('#rotate-stay').tap(); await page.waitForTimeout(300); }
        await shows(page, '대장간');
        const live = await page.evaluate(() => window.toastHits());
        await again();
        const fresh = await page.evaluate(() => window.toastHits());
        check(`화면을 ${name} 알림과 쪽지가 겹치지 않는다`, [live, fresh].every((v) => !v || v.hits.length === 0) && fresh.note, `${live ? live.hits.join(',') || '떠 있는 채로 확인' : '그사이 사라짐'} / ${fresh.hits.join(',')} ${fresh.at.join()}`);
      }
      // 메뉴를 펴거나 그만 보기를 누르면 쪽지가 비키고, 알림은 제자리로 간다
      if (await page.evaluate(() => window.__game.scene.getScene('UI').more.image.visible)) {
        const fold = (open) => page.evaluate((on) => { const ui = window.__game.scene.getScene('UI'); if (ui.menuOpen !== on) { ui.menuOpen = on; ui.layout(); } }, open);
        await fold(true);
        await gone(page);
        await again();
        const now = await page.evaluate(() => window.toastHits());
        check('메뉴를 펴면 쪽지가 숨고 알림은 제자리에 뜬다', !now.note && now.home && now.hits.length === 0, now.hits.join(','));
        await fold(false);
        check('메뉴를 접으면 쪽지가 돌아온다', await shows(page, '대장간'));
      }
      await note(page, 'stop').click();
      await gone(page);
      const last = await page.evaluate(() => window.toastHits());
      check('그만 보기를 누르면 알림이 제자리에 뜬다', last?.home && last.hits.length === 0, last?.hits.join(','));
    }
  }
  check('브라우저 오류가 없다', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  failed++;
  console.log(`FAIL  [${part}] 시험이 멈췄다  (${String(e).slice(0, 300)})`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
