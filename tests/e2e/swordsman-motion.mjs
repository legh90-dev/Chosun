/**
 * 검객의 여섯 동작을 실제 게임 화면에서 여덟 방향으로 되풀이해 본다. 몸과 칼이 늘 같은 칸인지, 칸이 빠짐없이 차례로 나오는지 확인한다.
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
await finish();
