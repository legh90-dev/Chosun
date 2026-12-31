/**
 * 달리는 모습을 실제 게임에서 본다. 여덟 방향, 멈춤과 출발, 방향 전환, 무기를 벗었을 때, 자동사냥, 달리며 공격하기, 회피.
 * 시험판(dist-preview)만 쓰며 서버에는 연결하지 않는다. 화면은 1/60초씩 직접 넘긴다.
 * 사용법: npm run test:run-pose                 두 직업을 함께
 *         node tests/e2e/run-pose.mjs archer     하나만
 *         RUN_DIST=<빌드 폴더> RUN_FILM=<저장할 폴더>  다른 빌드로 같은 길을 달리게 하며 장면을 모두 저장한다(수정 전후 비교)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { openArts } from './arts-page.mjs';

const JOBS = {
  archer: { name: '시험궁수', basic: 'hornBow', mythic: 'taejoBow' },
  swordsman: { name: '시험검객', basic: 'ironSword', mythic: 'chiljido' },
};
const part = process.argv[2];
if (!JOBS[part]) {
  const codes = await Promise.all(Object.keys(JOBS).map((n) => new Promise((done) => spawn(process.execPath, [...process.execArgv, process.argv[1], n], { stdio: 'inherit' }).on('exit', done))));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const { basic, mythic, name } = JOBS[part];
const film = process.env.RUN_FILM;
const { check, page, save, finish } = await openArts({ label: 'run', part, port: 4520 + Object.keys(JOBS).indexOf(part), classId: part, name, dist: process.env.RUN_DIST || 'dist-preview' });

await page.evaluate(async (mythic) => {
  const s = window.__game.scene.getScene('Game');
  const { player } = s.world;
  const wait = async (ok) => { for (let i = 0; i < 3000 && !ok(); i++) { window.step(1); await new Promise((r) => setTimeout(r, 4)); } if (!ok()) throw new Error('기다리던 일이 일어나지 않았다'); };
  s.world.devShop.authority = { can: () => true };
  player.level = 400;
  let there = false;
  s.travel('field').then(() => (there = true));
  await wait(() => there && s.settled);
  player.autoAttack = false;
  window.hunt = (on) => { if (s.world.autoHunt.enabled !== on) s.world.toggleAutoHunt(); };
  window.hunt(false);
  window.wear = async (look) => {
    const { inventory } = player;
    if (look === mythic) {
      if (!inventory.items.some((i) => i.itemId === mythic) && s.world.devShop.grant(mythic) !== 'ok') throw new Error('받지 못했다');
      inventory.equip(inventory.items.find((i) => i.itemId === mythic).uid);
    } else if (inventory.equipped.weapon) inventory.unequip('weapon');
    player.refreshStats();
    await wait(() => s.weapon === look && s.weaponWanted === look);
  };
  const { stick } = s.controls.touch;
  /** 화면 기준 방향으로 조이스틱을 민다. null이면 놓는다 */
  window.push = (d) => { [stick.x, stick.y] = d === null ? [0, 0] : [Math.cos((d * Math.PI) / 4), Math.sin((d * Math.PI) / 4)]; };
  /** 지금 보이는 몸, 무기, 다리의 칸 */
  window.seen = () => {
    const v = s.playerView, at = (img) => Number(img.frame.name.split('-').pop()) || Number(String(img.frame.name).match(/(\d+)$/)?.[1]);
    const legs = v.legs.visible;
    return { body: legs ? null : at(v.sprite), gear: at(v.gear[0].image), index: v.index, dir: v.dir, slot: v.index % 32, legs, travel: player.gait.travel, speed: player.gait.speed, x: player.pos.x, y: player.pos.y, anim: player.anim };
  };
  // 여덟 방향으로 내달려도 나무나 바위에 막히지 않는 빈터를 찾는다
  const { collision } = s.world.map;
  const free = (x, y) => { const p = { x, y }; collision.resolve(p, 0.6); return p.x === x && p.y === y; };
  const open = (x, y) => { for (let a = 0; a < 16; a++) for (let d = 0; d <= 6; d += 0.4) if (!free(x + Math.cos((a * Math.PI) / 8) * d, y + Math.sin((a * Math.PI) / 8) * d)) return false; return true; };
  for (let d = 0; d < 60 && !window.home; d++) for (let a = 0; a < 24 && !window.home; a++) { const x = player.pos.x + Math.cos((a * Math.PI) / 12) * d, y = player.pos.y + Math.sin((a * Math.PI) / 12) * d; if (open(x, y)) window.home = { x, y }; }
  if (!window.home) throw new Error('빈터가 없다');
  window.quiet = () => { for (const m of s.world.monsters) { m.pos.x = window.home.x + 60; } player.hp = player.maxHp; };
  /** 한 장면씩 넘기며 적는다. shots면 캐릭터 둘레만 잘라 함께 모은다 */
  window.film = async (frames, every = 0, each) => {
    const log = [], shots = [];
    const c = Object.assign(document.createElement('canvas'), { width: 260, height: 260 }), g = c.getContext('2d');
    for (let i = 0; i < frames; i++) {
      each?.(i);
      if (every && i % every === 0) {
        const img = new Image(); img.src = await window.shot(); await img.decode();
        const cam = s.cameras.main, w = cam.worldView, k = img.width / w.width;
        const px = (s.playerView.sprite.x - w.x) * k, py = (s.playerView.sprite.y - w.y) * k, r = 95 * k;
        g.drawImage(img, px - r, py - r * 1.35, r * 2, r * 2, 0, 0, 260, 260);
        shots.push(c.toDataURL('image/png'));
      } else window.step(1);
      log.push(window.seen());
    }
    return { log, shots };
  };
}, mythic);
const keep = (kind, shots) => {
  if (!film) return;
  mkdirSync(film, { recursive: true });
  shots.forEach((src, i) => writeFileSync(`${film}/${part}-${kind}-${String(i).padStart(3, '0')}.png`, Buffer.from(src.split(',')[1], 'base64')));
};
const every = film ? 2 : 0;
const go = (kind, frames, plan, look = mythic) => page.evaluate(async ([frames, plan, look, every]) => {
  const s = window.__game.scene.getScene('Game');
  window.push(null); window.quiet();
  Object.assign(s.world.player.pos, window.home);
  await window.wear(look);
  window.step(30);
  return window.film(frames, every, (i) => { window.quiet(); for (const [at, d] of plan) if (i === at) window.push(d); });
}, [frames, plan, look, every]).then((r) => (keep(kind, r.shots), r.log));
const RUN = [4, 5, 6, 7, 8, 9, 10, 11];
/** 달리는 칸이 차례로 하나씩 넘어간다 */
const flows = (log) => log.every((v, i) => { const p = log[i - 1]; return !p || p.slot < 4 || p.slot > 11 || v.slot < 4 || v.slot > 11 || [0, 1].includes((v.slot - p.slot + 8) % 8); });

for (const look of [mythic, basic]) {
  const label = look === basic ? '무기를 벗고' : '신화 무기를 들고';
  const all = [];
  for (let d = 0; d < 8; d++) all.push(await go(`${look}-dir${d}`, 72, [[0, d]], look));
  const runs = all.map((log) => log.slice(12));
  check(`${label} 여덟 방향으로 달리면 그 방향의 달리기 여덟 칸이 모두, 차례로 나온다`, runs.every((r, d) => r.every((v) => v.dir === d && RUN.includes(v.slot)) && RUN.every((n) => r.some((v) => v.slot === n)) && flows(r)), JSON.stringify(runs.map((r) => [r[0].dir, new Set(r.map((v) => v.slot)).size])));
  check(`${label} 달리는 내내 무기 그림이 몸과 같은 칸이다`, all.flat().every((v) => v.gear === v.index && v.body === v.index), JSON.stringify(all.flat().find((v) => v.gear !== v.index || v.body !== v.index) ?? ''));
}
{
  const log = await go('stop', 150, [[20, 0], [80, null], [110, 2]]);
  const kinds = log.map((v) => (v.slot < 4 ? 'i' : v.slot < 12 ? 'r' : '?')).join('');
  check('멈춤 → 달리기 → 멈춤 → 달리기가 다른 칸을 거치지 않고 이어진다', /^i+r+i+r+$/.test(kinds) && flows(log), kinds.replace(/(.)\1*/g, (m, c) => `${c}${m.length}`));
}
{
  const log = await go('turn', 200, [[0, 0], [40, 2], [70, 6], [100, 5], [120, 3], [150, 7]]);
  const jumps = log.slice(1).map((v, i) => Math.min((v.dir - log[i].dir + 8) % 8, (log[i].dir - v.dir + 8) % 8));
  check('방향을 바꿔도 45도씩 돌고 발걸음과 무기가 이어진다', Math.max(...jumps) <= 1 && flows(log) && log.every((v) => v.gear === v.index && RUN.includes(v.slot)));
}
{
  const r = await page.evaluate(async ([look, every]) => {
    const s = window.__game.scene.getScene('Game'), { player } = s.world;
    window.push(null); await window.wear(look);
    Object.assign(player.pos, window.home);
    window.hunt(true);
    let next = 0;
    const out = await window.film(420, every, (i) => {
      player.hp = player.maxHp;
      const alive = s.world.monsters.filter((m) => m.alive && m.def.rank === 'normal');
      // 번갈아 먼 곳에 두어 계속 달려가 싸우게 한다
      if (i >= next) { next = i + 140; const side = (i / 140) % 2 ? -1 : 1; alive.forEach((m, k) => { m.hp = 1e9; m.pos.x = window.home.x + side * (11 + k * 0.1); m.pos.y = window.home.y; }); }
    });
    window.hunt(false);
    return out;
  }, [mythic, every]);
  keep('auto', r.shots);
  const run = r.log.filter((v) => v.anim === 'walk' && v.speed > 0.35);
  check('자동사냥으로 달려갈 때도 같은 달리기 칸과 무기가 차례로 나온다', run.length > 40 && new Set(run.map((v) => v.slot)).size === 8 && run.every((v) => v.gear === v.index && RUN.includes(v.slot)) && r.log.some((v) => v.slot >= 12), `달린 장면 ${run.length}`);
}
{
  const r = await page.evaluate(async (every) => {
    const s = window.__game.scene.getScene('Game'), { player } = s.world;
    Object.assign(player.pos, window.home); window.quiet(); window.step(30); window.push(4); player.autoAttack = true;
    const out = await window.film(120, every, () => {
      window.quiet();
      const [m] = s.world.monsters.filter((v) => v.alive); m.hp = 1e9; m.pos.x = player.pos.x + 0.9; m.pos.y = player.pos.y + 0.4;
    });
    player.autoAttack = false; window.push(null);
    return out;
  }, every);
  keep('attack', r.shots);
  const hit = r.log.filter((v) => v.legs);
  check('달리며 공격하면 예전처럼 다리만 따로 달리고 무기는 공격 칸을 따른다', hit.length > 10 && hit.every((v) => v.gear === v.index && v.slot >= 12 && v.slot < 24), `${hit.length}장면`);
}
{
  const src = await page.evaluate(async () => { window.quiet(); window.push(1); window.step(50); const a = await window.shot(); window.push(null); return a; });
  save(`run-${part}`, src);
}
await finish();
