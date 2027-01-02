/**
 * 검객의 여섯 동작을 실제 게임 화면에서 여덟 방향으로 되풀이해 본다. 몸과 칼이 늘 같은 칸인지, 칸이 빠짐없이 차례로 나오는지 확인한다.
 * 무기마다 승인된 모양(기본 검은 휜 환도, 등급 검은 곧은 장검, 칠지도는 가지 달린 원화)으로 그려지는지, 달릴 때 칼이 가려지지 않는지도 게임이 읽은 그림에서 잰다.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 1/60초씩 직접 넘긴다.
 * 사용법: npm run test:swordsman-motion
 *         MOTION_DIST=<빌드 폴더> MOTION_FILM=<저장할 폴더> MOTION_PORT=<포트>  다른 빌드를 같은 조건으로 찍어 수정 전후를 견준다
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { openArts } from './arts-page.mjs';

const PARTS = { front: [0, 1, 2, 3], back: [4, 5, 6, 7] };
const part = process.argv[2];
if (!PARTS[part]) {
  const codes = await Promise.all(Object.keys(PARTS).map((n) => new Promise((done) => spawn(process.execPath, [...process.execArgv, process.argv[1], n], { stdio: 'inherit' }).on('exit', done))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const film = process.env.MOTION_FILM;
const { check, page, finish } = await openArts({ label: 'motion', part, port: Number(process.env.MOTION_PORT || 4530) + Object.keys(PARTS).indexOf(part), classId: 'swordsman', name: '시험검객', dist: process.env.MOTION_DIST || 'dist-preview' });

/** 동작마다 [이름, 장면 수, 나와야 할 칸] */
const MOTIONS = [
  ['idle', 60, [0, 1, 2, 3]], ['run', 60, [4, 5, 6, 7, 8, 9, 10, 11]], ['attack', 60, [12, 13, 14, 15, 16, 17]],
  ['skill', 60, [18, 19, 20, 21, 22, 23]], ['hit', 12, [24, 25]], ['death', 60, [26, 27, 28, 29, 30, 31]],
];
await page.evaluate(async () => {
  const s = window.__game.scene.getScene('Game'), { player } = s.world;
  window.__game.scene.getScene('UI').sys.setVisible(false);
  let there = false;
  s.travel('field').then(() => (there = true));
  for (let i = 0; i < 3000 && !(there && s.settled); i++) { window.step(1); await new Promise((r) => setTimeout(r, 4)); }
  if (!there) throw new Error('들판에 이르지 못했다');
  player.autoAttack = false;
  if (s.world.autoHunt.enabled) s.world.toggleAutoHunt();
  if (player.inventory.equipped.weapon) player.inventory.unequip('weapon');
  player.refreshStats();
  for (let i = 0; i < 3000 && !(s.weapon === 'ironSword' && s.weaponWanted === 'ironSword'); i++) { window.step(1); await new Promise((r) => setTimeout(r, 4)); }
  const { stick } = s.controls.touch, { collision } = s.world.map;
  const push = (d) => { [stick.x, stick.y] = d === null ? [0, 0] : [Math.cos((d * Math.PI) / 4), Math.sin((d * Math.PI) / 4)]; };
  const free = (x, y) => { const p = { x, y }; collision.resolve(p, 0.6); return p.x === x && p.y === y; };
  const open = (x, y) => { for (let a = 0; a < 16; a++) for (let d = 0; d <= 6; d += 0.4) if (!free(x + Math.cos((a * Math.PI) / 8) * d, y + Math.sin((a * Math.PI) / 8) * d)) return false; return true; };
  let home = null;
  for (let d = 0; d < 60 && !home; d++) for (let a = 0; a < 24 && !home; a++) { const x = player.pos.x + Math.cos((a * Math.PI) / 12) * d, y = player.pos.y + Math.sin((a * Math.PI) / 12) * d; if (open(x, y)) home = { x, y }; }
  if (!home) throw new Error('빈터가 없다');
  const quiet = () => { for (const m of s.world.monsters) m.pos.x = home.x + 60; };
  const at = (img) => Number(String(img.frame.name).match(/(\d+)$/)?.[1]);
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 320 }), g = c.getContext('2d');
  window.motion = async (kind, dir, frames, every) => {
    if (!player.alive) { player.revive({ ...home }); window.step(150); }
    quiet(); push(null); Object.assign(player.pos, home); player.hp = player.maxHp;
    push(dir); window.step(14); push(null); window.step(14);
    Object.assign(player.pos, home); window.step(40);
    const aim = { ...player.facing }, log = [], shots = [];
    if (kind === 'run') push(dir);
    if (kind === 'death') player.hp = 0;
    for (let i = 0; i < frames; i++) {
      quiet();
      if (kind !== 'death') player.hp = player.maxHp;
      if ((kind === 'attack' || kind === 'skill') && i % 30 === 0) player.beginAttack(aim, kind === 'skill');
      if (kind === 'hit') { player.invulnerable = 0; if (i === 0) player.takeDamage(1); }
      if (every && i % every === 0) {
        const img = new Image(); img.src = await window.shot(); await img.decode();
        const view = s.cameras.main.worldView, k = img.width / view.width, { x, y } = s.playerView.sprite, r = 95 * k;
        g.drawImage(img, (x - view.x) * k - r, (y - view.y) * k - r * 1.35, r * 2, r * 2, 0, 0, 320, 320);
        shots.push(c.toDataURL('image/png'));
      } else window.step(1);
      const v = s.playerView;
      log.push({ body: at(v.sprite), gear: at(v.gear[0].image), index: v.index, dir: v.dir, slot: v.index % 32, legs: v.legs.visible });
    }
    push(null);
    return { log, shots };
  };
});
if (film) mkdirSync(film, { recursive: true });
for (const [kind, frames, slots] of MOTIONS) {
  const logs = [];
  for (const d of PARTS[part]) {
    const r = await page.evaluate((a) => window.motion(...a), [kind, d, frames, film ? 2 : 0]);
    r.shots.forEach((src, i) => writeFileSync(`${film}/${kind}-${d}-${String(i).padStart(2, '0')}.png`, Buffer.from(src.split(',')[1], 'base64')));
    logs.push(r.log);
  }
  const main = logs.map((log) => log.filter((v) => slots.includes(v.slot)));
  check(`${kind}: 네 방향 모두 그 방향의 칸이 빠짐없이 나온다`, main.every((log, i) => log.every((v) => v.dir === PARTS[part][i]) && slots.every((n) => log.some((v) => v.slot === n))), JSON.stringify(main.map((log) => [log[0]?.dir, new Set(log.map((v) => v.slot)).size])));
  check(`${kind}: 칼이 내내 몸과 같은 칸이다`, logs.flat().every((v) => !v.legs && v.gear === v.index && v.body === v.index), JSON.stringify(logs.flat().find((v) => v.legs || v.gear !== v.index || v.body !== v.index) ?? ''));
  check(`${kind}: 칸이 건너뛰지 않고 차례로 넘어간다`, main.every((log) => log.every((v, i) => { const p = log[i - 1]; return !p || v.slot === p.slot || v.slot === p.slot + 1 || v.slot === slots[0]; })));
}

/** 게임이 읽은 무기 그림의 한 칸을 240px로 펴서 잰다. bow는 칼끝 쪽 48px이 곧은 줄에서 벗어난 정도, wide는 날의 너비, steel은 보이는 쇠빛의 점 */
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Game'), { player } = s.world;
  const c = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }), g = c.getContext('2d', { willReadFrequently: true });
  s.world.devShop.authority = { can: () => true };
  window.hold = async (id, look) => {
    const { inventory } = player;
    player.level = 1000;
    if (!id) { if (inventory.equipped.weapon) inventory.unequip('weapon'); } else {
      if (!inventory.items.some((i) => i.itemId === id)) s.world.devShop.grant(id);
      inventory.equip(inventory.items.find((i) => i.itemId === id).uid);
    }
    player.refreshStats();
    for (let i = 0; i < 3000 && !(s.weapon === look && s.weaponWanted === look); i++) { window.step(1); await new Promise((r) => setTimeout(r, 4)); }
    return s.weapon;
  };
  window.blade = (cell) => {
    const now = s.playerView.gear[0].image.frame, f = now.texture.get(now.name.replace(/\d+$/, cell));
    if (Number(f.name.match(/(\d+)$/)?.[1]) !== cell) throw new Error(`칸이 없다: ${cell}`);
    g.clearRect(0, 0, 240, 240); g.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, f.x, f.y, f.cutWidth, f.cutHeight);
    const { data } = g.getImageData(0, 0, 240, 240), pts = [], iron = []; let steel = 0;
    for (let i = 0; i < 57600; i++) { if (data[i * 4 + 3] > 200) { pts.push([i % 240, Math.floor(i / 240)]); if (Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) > 105) { steel++; iron.push([i % 240, Math.floor(i / 240)]); } } }
    const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, mx = mean(pts.map((q) => q[0])), my = mean(pts.map((q) => q[1]));
    let xx = 0, yy = 0, xy = 0; for (const [x, y] of pts) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
    const a = Math.atan2(2 * xy, xx - yy) / 2, way = Math.cos(a) * (mx - 120) + Math.sin(a) * (my - 130) < 0 ? -1 : 1, [ux, uy] = [Math.cos(a) * way, Math.sin(a) * way];
    const along = pts.map(([x, y]) => [(x - mx) * ux + (y - my) * uy, (y - my) * ux - (x - mx) * uy]), tip = Math.max(...along.map((q) => q[0]));
    const bins = Array.from({ length: 8 }, (_, k) => along.filter(([q]) => q >= tip - 54 + k * 6 && q < tip - 48 + k * 6).map((q) => q[1]));
    const line = bins.map((v) => (Math.min(...v) + Math.max(...v)) / 2), wide = mean(bins.map((v) => Math.max(...v) - Math.min(...v) + 1));
    // 가운데 점들에 맞춘 이차식의 굽은 만큼
    const basis = line.map((_, k) => (k - 3.5) ** 2 - 5.25), curve = line.reduce((sum, v, k) => sum + v * basis[k], 0) / basis.reduce((sum, v) => sum + v * v, 0);
    // 쇠빛이 칼의 방향으로 뻗은 길이. 떨어진 점 몇 개에 흔들리지 않게 양 끝 1%는 뺀다
    const spread = (list) => { const q = list.map(([x, y]) => x * ux + y * uy).sort((a, b) => a - b); return q[Math.floor(q.length * 0.99)] - q[Math.floor(q.length * 0.01)]; };
    return { long: spread(iron), whole: spread(pts), bow: Math.abs(curve) * 12.25, wide, steel };
  };
});
if (part === 'front') {
  const LOOKS = [[null, 'ironSword', 'curved'], ['sword3', 'rareSword', 'straight'], ['sword4', 'heroSword', 'straight'], ['sword5', 'legendSword', 'straight'], ['flameSword', 'flameSword', 'straight'], ['whiteTigerSword', 'tigerSword', 'straight'], ['chiljido', 'chiljido', 'seven']];
  for (const [id, look, shape] of LOOKS) {
    const worn = await page.evaluate((a) => window.hold(...a), [id, look]);
    // 남쪽 대기의 네 칸은 칼이 통째로 보인다
    const all = await page.evaluate(() => [64, 65, 66, 67].map(window.blade)), at = (k) => all.reduce((a, v) => a + v[k], 0) / 4, [bow, wide] = [at('bow'), at('wide')];
    const ok = { curved: bow > 0.6 && wide < 6.8, straight: bow < 0.35 && wide > 7 && wide < 10, seven: wide > 12 }[shape];
    check(`${look}: ${{ curved: '가늘고 휜 환도다', straight: '곧은 장검이다', seven: '가지가 벌어진 칠지도다' }[shape]}`, worn === look && ok, `휨 ${bow.toFixed(2)}px, 너비 ${wide.toFixed(1)}px`);
  }
} else {
  const names = { 2: '남쪽', 3: '남서쪽', 4: '서쪽' };
  await page.evaluate((a) => window.hold(...a), [null, 'ironSword']);
  for (const d of [2, 3, 4]) {
    const steel = await page.evaluate((d) => [4, 5, 6, 7, 8, 9, 10, 11].map((i) => window.blade(d * 32 + i).steel), d);
    check(`${names[d]}으로 달릴 때 칼날이 가려지지 않는다`, Math.min(...steel) > 140, `가장 적은 칸 ${Math.min(...steel)}점`);
  }
  // 등을 보인 방향에서 칼이 몸에 가리던 두 동작. 일곱 무기를 모두 들려 본다. 고치기 전에는 48~50px, 44~47px이었다.
  // 칠지도는 날이 어두운 청록이라 쇠빛으로 잴 수 없어 그림 전체의 길이로 잰다. 고치기 전에는 41px, 39px이었다
  for (const [id, look] of [[null, 'ironSword'], ['sword3', 'rareSword'], ['sword4', 'heroSword'], ['sword5', 'legendSword'], ['flameSword', 'flameSword'], ['whiteTigerSword', 'tigerSword'], ['chiljido', 'chiljido']]) {
    const worn = await page.evaluate((a) => window.hold(...a), [id, look]);
    const seven = look === 'chiljido', [idle, art, cut, chop] = await page.evaluate((k) => [[160, 161, 162, 163], [213, 214, 215], [239, 240], [181, 182, 183]].map((l) => Math.min(...l.map((i) => window.blade(i)[k]))), seven ? 'whole' : 'long');
    check(`${look}: 북서쪽 대기와 북쪽 무공에서 칼날이 가려지지 않는다`, worn === look && idle > (seven ? 46 : 54) && art > (seven ? 48 : 52), `가장 짧은 칸 ${idle.toFixed(0)}px, ${art.toFixed(0)}px`);
    // 고치기 전에는 27~37px, 36~37px이었다(화염검은 20px, 칠지도는 27px, 33px)
    check(`${look}: 북동쪽 공격과 북서쪽 무공에서 벤 뒤의 칼날이 짧아 보이지 않는다`, cut > (seven ? 42 : 46) && chop > (seven ? 42 : 46), `가장 짧은 칸 ${cut.toFixed(0)}px, ${chop.toFixed(0)}px`);
  }
}
await finish();
