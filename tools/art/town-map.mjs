/**
 * 넓은 마을 지도의 바탕 그림(art/town-map.webp)을 게임 화면에서 그대로 찍는다. playwright와 Chromium이 필요하다.
 *   node tools/art/town-map.mjs [cheongun|jongno]   마을의 지형이나 집을 바꾼 뒤에 다시 찍고, node tools/art/pack.mjs로 묶는다
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const WIDTH = 1360;
const TOWN = process.argv[2] ?? 'cheongun';
const server = await createServer({ mode: 'town', logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  const at = (id) => page.locator(`#select [data-id="${id}"]`);
  await at('name').fill('화공');
  await at('make').click();
  await at('start').click();
  await page.waitForFunction(() => window.__game?.scene.isActive('UI'), null, { timeout: 60000 });
  if (TOWN !== 'cheongun') await page.evaluate((id) => window.__game.scene.getScene('Game').travel(id), TOWN);
  await page.waitForFunction((id) => { const s = window.__game.scene.getScene('Game'); return s.world.map.town?.id === id && !s.travelling; }, TOWN);
  await page.waitForTimeout(1500);
  const { url, name } = await page.evaluate(async (width) => {
    const { view: TOWN_VIEW, mapArt: name } = window.__game.scene.getScene('Game').world.map.town;
    const game = window.__game;
    const scene = game.scene.getScene('Game');
    const { zoneView, cameras } = scene;
    game.scene.stop('UI');
    scene.scene.pause();
    scene.townView.destroy();
    await Promise.all(zoneView.ground.filter((c) => c.state === 'none').map((c) => zoneView.loadChunk(c)));
    const cam = cameras.main;
    cam.stopFollow();
    const zoom = width / TOWN_VIEW.width;
    cam.setZoom(zoom).centerOn(TOWN_VIEW.x + TOWN_VIEW.width / 2, TOWN_VIEW.y + TOWN_VIEW.height / 2);
    cam.preRender();
    zoneView.update({ x: -99, y: -99 });
    // 배경과 물체만 남긴다.
    const keep = new Set([...zoneView.ground, ...zoneView.scenery].map((o) => o.image));
    for (const o of scene.children.list) if (!keep.has(o)) o.setVisible(false);
    await new Promise((done) => game.events.once('postrender', () => requestAnimationFrame(done)));
    const height = Math.round((width * TOWN_VIEW.height) / TOWN_VIEW.width);
    const { width: gw, height: gh } = game.scale;
    const image = await new Promise((done) => game.renderer.snapshotArea(Math.round((gw - width) / 2), Math.round((gh - height) / 2), width, height, done));
    const c = Object.assign(document.createElement('canvas'), { width, height });
    const g = c.getContext('2d');
    g.filter = 'saturate(1.08) brightness(1.12)';
    g.drawImage(image, 0, 0);
    return { url: c.toDataURL('image/webp', 0.82), name };
  }, WIDTH);
  const file = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`art/${name}.webp`, file);
  console.log(`art/${name}.webp  ${(file.length / 1024) | 0}KB`);
} finally {
  await browser.close();
  await server.close();
}
