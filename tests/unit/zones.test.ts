import { describe, expect, it } from 'vitest';
import { createZoneMap, isBuilding } from '../../src/data/gameMap';
import { GRADES, ITEMS, itemDef, type EquipmentItem, type Grade } from '../../src/data/items';
import { DROPS, gearPool, rollLoot } from '../../src/data/loot';
import { earnedPoints, recommend } from '../../src/data/attributes';
import { MAX_LEVEL, fromOldLevel } from '../../src/data/levels';
import { MONSTERS, type MonsterType } from '../../src/data/monsters';
import { FIXED_GOODS, RANDOM_GOODS, SHOP_GRADES } from '../../src/data/shop';
import { WEAPON_EFFECTS } from '../../src/data/weaponEffects';
import { MAP_SIZE, ZONES, levelGap, neighborZone, recommendedZone, zoneDef, type ZoneId } from '../../src/data/zones';
import { Monster } from '../../src/monsters/Monster';
import { FlowField } from '../../src/systems/FlowField';
import { dist, seededRandom } from '../../src/systems/math';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const DT = 1 / 60;
const IDS = ZONES.map((z) => z.id);
const START_KIT = { gold: 0 };

function run(w: World, seconds: number, intent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    w.update(DT, intent);
    events.push(...w.drainEvents());
  }
  return events;
}
/** level은 옛 레벨(1~100)로 적는다. 게임에는 새 레벨로 바꿔 넣는다 */
function worldIn(zone: ZoneId, level = 60, seed = 1): World {
  const w = new World(createZoneMap(zone), seededRandom(seed));
  w.player.level = Math.min(MAX_LEVEL, fromOldLevel(level));
  // 추천대로 스텟을 투자한 캐릭터로 본다.
  w.player.attributes = recommend('archer', earnedPoints(w.player.level));
  w.player.refreshStats();
  w.player.hp = w.player.maxHp;
  w.player.autoAttack = false;
  return w;
}
/** 몬스터 하나를 규칙대로 쓰러뜨린다 */
function kill(w: World, m: Monster): WorldEvent[] {
  // 입구 앞은 늘 비어 있다.
  w.player.pos = { ...w.map.playerStart };
  const events: WorldEvent[] = [];
  for (let i = 0; i < 600 && m.alive; i++) {
    w.player.stats = { ...w.player.stats, attack: 1e7, accuracy: 5 };
    m.update = () => undefined;
    m.pos = { x: w.player.pos.x, y: w.player.pos.y - 1 };
    w.player.hp = w.player.maxHp;
    w.update(DT, { ...IDLE, attack: true });
    events.push(...w.drainEvents());
  }
  expect(m.alive).toBe(false);
  return events;
}

describe('사냥터', () => {
  it('열 곳의 이름, 추천 레벨, 몬스터가 기획과 같다', () => {
    expect(ZONES.map((z) => [z.name, ...z.level])).toEqual([
      ['작은 동물의 숲', 1, 100], ['산짐승의 들판', 101, 200], ['중소형 맹수의 계곡', 201, 300], ['대형 맹수의 검은 숲', 301, 400], ['산적과 도적의 산채', 401, 500],
      ['왜구와 해안의 침략자', 501, 600], ['원혼의 묘역', 601, 700], ['망령의 계곡', 701, 800], ['귀곡의 숲', 801, 900], ['지옥문과 사령의 전당', 901, 1000],
    ]);
    const names = ZONES.map((z) => z.monsters.map((m) => MONSTERS[m.type].name).sort());
    const plan = [
      ['토끼', '염소', '돼지', '닭', '들쥐'], ['들개', '멧돼지', '황소', '야생마', '사나운 산양'], ['여우', '시라소니', '삵', '표범', '독수리'], ['늑대', '호랑이', '곰', '흑표범', '백호'],
      ['산적', '도적', '산적 궁수', '도적 자객', '산채 무사'], ['왜구 병사', '왜구 궁수', '닌자', '일본 무사', '일본 승려', '무장 자객'],
    ];
    plan.forEach((list, i) => expect(names[i]).toEqual([...list].sort()));
    const ghosts = names.slice(6).flat();
    for (const name of ['원혼', '처녀귀신', '달걀귀신', '망령', '구미호', '도깨비', '저승사자', '악귀', '나찰']) expect(ghosts).toContain(name);
    expect(MONSTERS[ZONES[4].midBoss.type].name).toBe('산채 두목');
    expect(MONSTERS[ZONES[9].lord.type].name).toBe('원귀의 군주');
    // 어느 몬스터도 두 사냥터에 겹쳐 나오지 않는다.
    const all = ZONES.flatMap((z) => [...z.monsters.map((m) => m.type), z.midBoss.type, z.lord.type]);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(Object.keys(MONSTERS).length);
    for (const z of ZONES) for (const m of z.monsters) {
      expect(MONSTERS[m.type].level).toBeGreaterThanOrEqual(z.level[0]);
      expect(MONSTERS[m.type].level).toBeLessThanOrEqual(z.level[1]);
    }
  });

  it.each(IDS)('%s: 넓은 맵 어디서나 걸어서 닿는 곳에 몬스터가 나뉘어 있다', (id) => {
    const map = createZoneMap(id);
    expect(map.size).toBe(MAP_SIZE);
    expect(createZoneMap(id).props).toEqual(map.props);
    expect(createZoneMap(id).spawns).toEqual(map.spawns);
    const flow = new FlowField(map.collision);
    flow.update(map.playerStart);
    const reach = (p: { x: number; y: number }) => flow.distanceAt(Math.floor(p.x), Math.floor(p.y));
    expect(map.spawns.length).toBeGreaterThanOrEqual(70);
    expect(new Set(map.spawns.map((s) => s.type)).size).toBe(zoneDef(id).monsters.length);
    for (const s of map.spawns) {
      expect(reach(s.pos)).toBeLessThan(Infinity);
      expect(dist(s.pos, map.playerStart)).toBeGreaterThan(5);
      for (const spot of s.area!.spots) expect(reach(spot)).toBeLessThan(Infinity);
    }
    expect(reach(map.exitStart!)).toBeLessThan(Infinity);
    for (const p of map.portals!) expect(reach(p.pos)).toBeLessThan(Infinity);
    // 맵을 16칸씩 나눈 25구역 가운데 대부분에 몬스터가 있다.
    expect(new Set(map.spawns.map((s) => Math.floor(s.pos.x / 16) * 10 + Math.floor(s.pos.y / 16))).size).toBeGreaterThanOrEqual(18);
    let open = 0;
    let reachable = 0;
    for (let y = 0; y < map.size; y++) for (let x = 0; x < map.size; x++) if (map.collision.isOpen(x, y)) {
      open++;
      if (flow.distanceAt(x, y) < Infinity) reachable++;
    }
    expect(open / map.size ** 2).toBeGreaterThan(0.6);
    expect(reachable / open).toBeGreaterThan(0.98);
    for (const d of map.decor) expect(map.ground[Math.floor(d.pos.y) * map.size + Math.floor(d.pos.x)]).toMatch(/^grass/);
  });

  it('건물은 3x3 타일을 막고 다른 물체와 겹치지 않으며, 난간은 길을 막지 않는다', () => {
    for (const id of IDS) {
      const map = createZoneMap(id);
      for (const b of map.props.filter((p) => isBuilding(p.type))) {
        for (let y = b.ty - 1; y <= b.ty + 1; y++) for (let x = b.tx - 1; x <= b.tx + 1; x++) expect(map.collision.isOpen(x, y)).toBe(false);
        expect(map.props.filter((p) => Math.abs(p.tx - b.tx) <= 1 && Math.abs(p.ty - b.ty) <= 1)).toHaveLength(1);
      }
      for (const r of map.props.filter((p) => p.type === 'rail')) expect(map.collision.isOpen(r.tx, r.ty)).toBe(true);
    }
  });

  it('추천 사냥터는 레벨에 따라 정해지고, 추천 레벨에서 벗어난 만큼을 안다', () => {
    expect([1, 100, 101, 200, 201, 350, 401, 990].map((l) => recommendedZone(l).id)).toEqual(['forest', 'forest', 'field', 'field', 'valley', 'blackwood', 'stronghold', 'hellgate']);
    expect(levelGap(ZONES[1], 60)).toBeLessThan(0);
    expect(levelGap(ZONES[1], 150)).toBe(0);
    expect(levelGap(ZONES[0], 150)).toBeGreaterThan(0);
    expect(neighborZone('forest', 1)?.id).toBe('field');
    expect(neighborZone('forest', -1)).toBeNull();
  });

  it('레벨과 상관없이 옮겨 가고, 성장과 소지품은 그대로이며 몬스터가 바뀐다', () => {
    const w = worldIn('forest', 7);
    const { player } = w;
    player.gold = 500;
    player.inventory.add('hide', 3);
    player.skills.learn('volley');
    player.skills.states.volley.mastery = 12;
    expect(w.travel('forest')).toBe('same');
    player.level = 8;
    w.toggleAutoHunt();
    w.drainEvents();
    expect(w.travel('field')).toBe('ok');
    expect(w.drainEvents()).toContainEqual({ type: 'zoneChanged', from: 'forest', to: 'field' });
    expect(w.zone?.id).toBe('field');
    expect(player.pos).toEqual(w.map.playerStart);
    expect(new Set(w.monsters.map((m) => m.type))).toEqual(new Set(ZONES[1].monsters.map((m) => m.type)));
    expect(w.autoHunt.enabled).toBe(true);
    expect(w.autoHunt.anchor).toEqual(w.map.playerStart);
    expect(player).toMatchObject({ level: 8, gold: 500 });
    expect(player.inventory.countOf('hide')).toBe(3);
    expect(player.skills.states.volley.mastery).toBe(12);
    const before = player.exp;
    run(w, 60);
    expect(player.exp + player.level * 1e6).toBeGreaterThan(before + 8e6);
    // 되돌아오면 숲의 출구 쪽에 선다.
    expect(w.previousZone).toBe('forest');
    player.hp = player.maxHp;
    expect(w.travel('forest')).toBe('ok');
    expect(player.pos).toEqual(w.map.exitStart);
  });

  it('낮은 사냥터는 언제든 갈 수 있고, 쓰러진 동안에는 옮길 수 없다', () => {
    const w = worldIn('stronghold', 50);
    expect(w.travel('forest')).toBe('ok');
    run(w, 2.1);
    w.player.takeDamage(1e9);
    expect(w.travel('stronghold')).toBe('dead');
  });

  it('바닥의 전리품은 옮길 때 한 번만 챙긴다', () => {
    const w = worldIn('forest', 30);
    w.player.gold = START_KIT.gold;
    const m = w.monsters[0];
    kill(w, m);
    const waiting = w.drops.filter((d) => d.kind === 'gold').reduce((n, d) => n + d.amount, 0);
    const had = w.player.gold;
    w.travel('field');
    expect(w.player.gold).toBe(had + waiting);
    run(w, 3);
    expect(w.player.gold).toBe(had + waiting);
    expect(w.drops).toHaveLength(0);
  });

  it('길 끝에 서 있으면 이웃 사냥터로 가는 신호가 한 번 오고, 자동사냥 중에는 오지 않는다', () => {
    const w = worldIn('forest');
    w.monsters = [];
    w.player.pos = { ...w.map.portals![0].pos };
    expect(run(w, 2).filter((e) => e.type === 'portal')).toEqual([{ type: 'portal', to: 'field' }]);
    w.autoHunt.start(w.player.pos);
    w.autoHunt.update = () => ({ x: 0, y: 0 });
    expect(run(w, 2).filter((e) => e.type === 'portal')).toEqual([]);
  });

  it('몬스터 수는 처음보다 늘지 않고, 죽은 만큼 다시 채워진다', () => {
    const w = worldIn('field');
    const total = w.monsters.length;
    for (let i = 0; i < 6; i++) kill(w, w.monsters.find((m) => m.alive)!);
    run(w, 1);
    expect(w.monsters.filter((m) => m.alive).length).toBeLessThan(total);
    w.player.pos = { x: 2.5, y: 2.5 };
    for (let i = 0; i < 40; i++) {
      w.player.hp = w.player.maxHp;
      run(w, 1);
      expect(w.monsters.filter((m) => m.alive && m.def.rank === 'normal').length).toBeLessThanOrEqual(total);
    }
    expect(w.monsters.filter((m) => m.alive && m.def.rank === 'normal')).toHaveLength(total);
  });

  it('화면 밖 멀리 있는 몬스터는 계산하지 않는다', () => {
    const w = worldIn('forest');
    const far = w.monsters.filter((m) => dist(m.pos, w.player.pos) > 25);
    const before = far.map((m) => ({ ...m.pos }));
    let calls = 0;
    for (const m of far) {
      const original = m.update.bind(m);
      m.update = (...a) => { calls++; original(...a); };
    }
    run(w, 5);
    expect(calls).toBe(0);
    expect(far.map((m) => m.pos)).toEqual(before);
  });
});

describe('준보스', () => {
  const bossRule = (id: ZoneId) => ZONES.find((z) => z.id === id)!.midBoss;

  it('가만히 있으면 나타나지 않고, 정해진 수를 잡은 뒤에만 확률로 나타나며, 한 번에 하나만 있다', () => {
    const idle = worldIn('forest');
    idle.monsters = [];
    expect(run(idle, 200).some((e) => e.type === 'bossSpawn')).toBe(false);

    const w = worldIn('forest', 60, 3);
    const { minKills } = bossRule('forest');
    let kills = 0;
    let seen: WorldEvent | undefined;
    while (!seen && kills < 400) {
      const target = w.monsters.find((m) => m.alive && m.def.rank === 'normal');
      if (!target) { run(w, 16); continue; }
      const events = kill(w, target);
      kills++;
      seen = events.find((e) => e.type === 'bossSpawn');
      if (kills < minKills) expect(seen).toBeUndefined();
    }
    expect(seen).toMatchObject({ type: 'bossSpawn', monster: { type: 'fightingCock' } });
    const count = () => w.monsters.filter((m) => m.alive && m.def.rank !== 'normal').length;
    expect(count()).toBe(1);
    for (let i = 0; i < 60; i++) {
      const target = w.monsters.find((m) => m.alive && m.def.rank === 'normal');
      if (target) kill(w, target);
      else run(w, 16);
      expect(count()).toBeLessThanOrEqual(1);
    }
    w.summonBoss('fightingCock');
    expect(count()).toBeLessThanOrEqual(1);
  });

  it('출현 확률은 데이터에 적힌 값과 맞는다', () => {
    for (const id of IDS) {
      const { chance, minKills } = bossRule(id);
      const w = worldIn(id, 110, 11);
      const director = w.bosses!;
      const victim = new Monster(w.zone!.monsters[0].type, { x: 40, y: 40 });
      let hits = 0;
      const rolls = 40000;
      for (let i = 0; i < minKills - 1; i++) expect(director.onKill(victim, MAX_LEVEL)).toBeNull();
      for (let i = 0; i < rolls; i++) if (director.onKill(victim, MAX_LEVEL)) hits++;
      expect(hits / rolls).toBeGreaterThan(chance * 0.85);
      expect(hits / rolls).toBeLessThan(chance * 1.15);
    }
  });

  it('주인공의 레벨이 한참 모자라면 나타나지 않는다', () => {
    const w = worldIn('field', 8);
    const victim = new Monster('rabbit', { x: 40, y: 40 });
    for (let i = 0; i < 2000; i++) expect(w.bosses!.onKill(victim, 71)).toBeNull();
  });

  it('걸어서 닿는 가까운 곳에 나타나고, 처치하면 대기 시간 동안 다시 나타나지 않는다', () => {
    for (const id of IDS) {
      const w = worldIn(id, 110, 5);
      run(w, 0.1);
      const { type, cooldownSec, omen } = bossRule(id);
      w.summonBoss(type);
      const event = w.drainEvents().find((e) => e.type === 'bossSpawn');
      expect(event).toMatchObject({ omen });
      const boss = w.bosses!.active!;
      const d = dist(boss.pos, w.player.pos);
      expect(d).toBeGreaterThan(4);
      expect(d).toBeLessThan(15);
      const events = kill(w, boss);
      expect(w.bosses!.active).toBeNull();
      expect(w.progress[id].bossKills).toBe(1);
      // 경험치와 골드가 일반 몬스터보다 훨씬 많다.
      const normal = MONSTERS[w.zone!.monsters[2].type];
      expect(boss.def.exp).toBeGreaterThan(normal.exp * 8);
      expect(w.drops.filter((x) => x.kind === 'item').length + events.filter((e) => e.type === 'pickup' && e.kind === 'item').length).toBeGreaterThan(0);
      const victim = new Monster(w.zone!.monsters[0].type, { x: 40, y: 40 });
      for (let i = 0; i < 3000; i++) expect(w.bosses!.onKill(victim, MAX_LEVEL)).toBeNull();
      w.bosses!.update(cooldownSec + 1, w.player.pos);
      expect(Array.from({ length: 3000 }, () => w.bosses!.onKill(victim, MAX_LEVEL)).some(Boolean)).toBe(true);
    }
  });

  it('준보스를 정해진 수만큼 잡으면 사냥터의 주인이 나타나고, 잡으면 다시 센다', () => {
    const w = worldIn('field');
    run(w, 0.1);
    const lord = w.zone!.lord!;
    const next = (): MonsterType => {
      w.bosses!.update(1e4, w.player.pos);
      const victim = new Monster('dhole', { x: 40, y: 40 });
      for (;;) {
        const t = w.bosses!.onKill(victim, MAX_LEVEL);
        if (t) return t;
      }
    };
    for (let i = 0; i < lord.midBossKills; i++) {
      expect(next()).toBe('madBeast');
      w.summonBoss('madBeast');
      kill(w, w.bosses!.active!);
    }
    expect(next()).toBe(lord.type);
    w.summonBoss(lord.type);
    expect(w.bosses!.active!.def.rank).toBe('boss');
    kill(w, w.bosses!.active!);
    expect(w.progress.field.towardLord).toBe(0);
    expect(next()).toBe('madBeast');
  });

  it('싸우지 않고 오래 두면 떠난다', () => {
    const w = worldIn('forest');
    run(w, 0.1);
    w.summonBoss('madBeast');
    w.player.pos = { x: 40.5, y: 3.5 };
    w.monsters = w.monsters.filter((m) => m.def.rank !== 'normal');
    w.bosses!.active!.pos = { x: 5, y: 75 };
    expect(run(w, 100).filter((e) => e.type === 'bossLeave')).toHaveLength(1);
    expect(w.monsters.some((m) => m.def.rank !== 'normal')).toBe(false);
  });

  it('각자의 방식으로 공격한다: 원거리, 독, 광역', () => {
    const fight = (type: MonsterType, seconds: number) => {
      const w = worldIn('forest', 60, 2);
      w.monsters = [new Monster(type, { x: w.player.pos.x + 2, y: w.player.pos.y })];
      const kinds = new Set<string>();
      let hp = 0;
      const events: WorldEvent[] = [];
      for (let t = 0; t < seconds; t += DT) {
        w.update(DT, IDLE);
        events.push(...w.drainEvents());
        for (const s of w.monsterShots) kinds.add(s.kind);
        hp = w.player.hp;
        w.player.hp = w.player.maxHp;
      }
      return { events, kinds, hp };
    };
    expect(fight('wraithElder', 12).kinds).toEqual(new Set(['ghostFire']));
    const poison = fight('miasmaGhost', 14);
    expect(poison.kinds.has('venom')).toBe(true);
    expect(poison.events.filter((e) => e.type === 'poisonTick').length).toBeGreaterThan(3);
    for (const type of ['madBeast', 'rakshasaKing', 'ruinGuardian'] as const) expect(fight(type, 14).events.some((e) => e.type === 'areaStrike')).toBe(true);
    expect(fight('sangun', 6).events.some((e) => e.type === 'damage' && e.target === 'player')).toBe(true);
  });

  it('범위 공격은 예비 동작 중에 벗어나면 맞지 않는다', () => {
    const w = worldIn('forest', 60);
    const boss = new Monster('rakshasaKing', { x: w.player.pos.x + 2, y: w.player.pos.y });
    boss.move = boss.def.specials![0].move;
    w.monsters = [boss];
    while (boss.state !== 'windup') w.update(DT, IDLE);
    expect(boss.windupProgress).toBeGreaterThanOrEqual(0);
    w.drainEvents();
    w.player.pos = { x: boss.pos.x - 5, y: boss.pos.y };
    const events: WorldEvent[] = [];
    while (boss.state === 'windup') { w.update(DT, IDLE); events.push(...w.drainEvents()); }
    expect(events.some((e) => e.type === 'areaStrike')).toBe(true);
    expect(events.some((e) => e.type === 'damage' && e.target === 'player')).toBe(false);
  });
});

describe('자동사냥과 준보스', () => {
  const setup = (bossPriority: boolean) => {
    const w = worldIn('forest', 40, 4);
    run(w, 0.1);
    w.autoHunt.config.bossPriority = bossPriority;
    w.toggleAutoHunt();
    run(w, 2);
    w.monsters.push(new Monster('boar', { x: w.player.pos.x + 1.5, y: w.player.pos.y }));
    w.summonBoss('madBeast');
    return { w, boss: w.bosses!.active! };
  };

  it('나타나면 대상을 바꿔 먼저 잡고, 처치한 뒤 일반 사냥으로 돌아온다', () => {
    const { w, boss } = setup(true);
    run(w, 1);
    expect(w.autoHunt.target).toBe(boss);
    let died = 0;
    let after = 0;
    for (let i = 0; i < 60 * 60 && after < 3; i++) {
      w.update(DT, IDLE);
      for (const e of w.drainEvents()) if (e.type === 'monsterDeath') e.monster === boss ? died++ : died && after++;
    }
    expect(died).toBe(1);
    expect(after).toBe(3);
  });

  it('우선 공격을 끄면 가까운 적부터 잡는다', () => {
    const { w, boss } = setup(false);
    w.update(DT, IDLE);
    expect(w.autoHunt.target).not.toBe(boss);
  });

  it('사라진 준보스에 매달리지 않는다', () => {
    const { w, boss } = setup(true);
    run(w, 1);
    expect(w.autoHunt.target).toBe(boss);
    w.monsters = w.monsters.filter((m) => m !== boss);
    run(w, 0.2);
    expect(w.autoHunt.target).not.toBe(boss);
    expect(run(w, 20).some((e) => e.type === 'monsterDeath')).toBe(true);
  });

  it('이길 수 없으면 물러났다가 일반 사냥으로 돌아가고, 멈추지 않는다', () => {
    const w = worldIn('forest', 16, 8);
    run(w, 0.1);
    w.toggleAutoHunt();
    const boss = new Monster('bullKing', { x: w.player.pos.x + 5, y: w.player.pos.y - 5 });
    w.bosses!.active = boss;
    w.monsters.push(boss);
    let deaths = 0;
    let kills = 0;
    const states = new Set<string>();
    for (let i = 0; i < 60 * 400; i++) {
      w.update(DT, IDLE);
      states.add(w.autoHunt.state);
      for (const e of w.drainEvents()) {
        if (e.type === 'monsterDeath') kills++;
        if (e.type === 'playerDeath') { deaths++; w.revivePlayer(); w.toggleAutoHunt(); }
      }
    }
    expect(states).toContain('retreat');
    expect(deaths).toBeLessThanOrEqual(4);
    expect(w.bosses!.active).not.toBe(boss);
    expect(kills).toBeGreaterThan(30);
  });
});

describe('드롭과 상점', () => {
  const types = Object.keys(MONSTERS) as MonsterType[];
  const ranks = (r: string) => types.filter((t) => MONSTERS[t].rank === r);

  it('등급별 획득처가 기획과 같다', () => {
    /** 신화 장비는 산채부터의 보스만 떨어뜨린다 */
    const top = (t: MonsterType) => MONSTERS[t].rank === 'boss' && MONSTERS[t].level > 500;
    for (const t of types) {
      const { gear, items } = DROPS[t];
      const { rank } = MONSTERS[t];
      const gradesOf = (g: Grade) => items.filter((i) => itemDef(i.item).grade === g && itemDef(i.item).type === 'equipment');
      if (rank === 'normal') {
        expect(gear.common! + gear.uncommon!).toBeGreaterThan(0.03);
        expect(gear.rare).toBeLessThanOrEqual(0.01);
        expect(gear.hero ?? 0).toBeLessThanOrEqual(0.0005);
        expect(gear.legend ?? 0).toBe(0);
        for (const g of ['hero', 'legend', 'unique', 'mythic'] as const) expect(gradesOf(g)).toEqual([]);
      } else expect(gear.rare).toBeGreaterThan(0.3);
      if (!top(t)) {
        expect(gear.mythic ?? 0).toBe(0);
        expect(gradesOf('mythic')).toEqual([]);
      } else expect(gear.mythic).toBeGreaterThan(0);
      for (const { item, chance } of items) {
        expect(ITEMS.has(item), item).toBe(true);
        expect(chance).toBeGreaterThan(0);
        expect(chance).toBeLessThanOrEqual(1);
      }
      for (const g of Object.keys(gear) as Grade[]) expect(gearPool(t, g).length, `${t} ${g}`).toBeGreaterThan(0);
    }
  });

  it('실제로 굴린 결과가 적힌 확률과 맞는다', () => {
    const rand = seededRandom(77);
    const n = 60000;
    for (const t of ['bandit', 'sangun', 'ruinGuardian'] as const) {
      const got: Partial<Record<Grade, number>> = {};
      const own = new Set(DROPS[t].items.map((i) => i.item));
      const each = new Map<string, number>();
      for (let i = 0; i < n; i++) for (const id of rollLoot(t, rand)) {
        each.set(id, (each.get(id) ?? 0) + 1);
        const def = itemDef(id);
        if (def.type === 'equipment' && !own.has(id)) got[def.grade] = (got[def.grade] ?? 0) + 1;
      }
      const near = (count: number, chance: number) => expect(Math.abs(count / n - chance)).toBeLessThan(4 * Math.sqrt((chance * (1 - chance)) / n) + 1e-9);
      for (const [g, chance] of Object.entries(DROPS[t].gear) as [Grade, number][]) near(got[g] ?? 0, chance);
      for (const { item, chance } of DROPS[t].items) near(each.get(item) ?? 0, chance);
    }
  });

  it('고유 장비는 정해진 몬스터만 떨어뜨리고 상점과 일반 후보에는 없다', () => {
    const owners = { 백호의_장궁: ['sangun'], 나찰의_갑옷: ['banditChief'], 원혼의_목걸이: ['bullKing'], 수호자의_반지: ['banditKing'], '숲지기의_뿔활': ['blackGoat'], 명부의_심판: ['wraithLord'] };
    for (const [name, from] of Object.entries(owners)) {
      const def = [...ITEMS.values()].find((i) => i.name === name.replace('_', ' ')) as EquipmentItem;
      expect(def.unique).toBe(true);
      expect(types.filter((t) => DROPS[t].items.some((i) => i.item === def.id))).toEqual(from);
    }
    for (const t of types) for (const g of Object.keys(GRADES) as Grade[]) expect(gearPool(t, g).some((i) => i.unique)).toBe(false);
  });

  it('상점은 일반, 고급, 희귀만 팔고 고유 장비는 팔지 않는다', () => {
    const goods = [...Object.values(FIXED_GOODS).flat(), ...Object.values(RANDOM_GOODS.pool).flat().map((p) => p.item)];
    for (const id of goods) {
      const def = itemDef(id);
      expect(SHOP_GRADES, id).toContain(def.grade);
      if (def.type === 'equipment') expect(def.unique || def.weaponEffect !== null).toBe(false);
    }
    // 어떤 레벨에서도 영웅 이상은 진열되지 않는다.
    const w = worldIn('forest');
    for (let i = 0; i < 300; i++) {
      w.shop.nextRefresh = 0;
      w.shop.refresh();
      for (const o of w.shop.random) expect(SHOP_GRADES).toContain(itemDef(o.itemId).grade);
    }
  });

  it('준보스는 정수를 항상 떨어뜨린다', () => {
    for (const t of ranks('midboss')) expect(rollLoot(t, seededRandom(1))).toContain('beastCore');
    for (const t of ranks('boss')) expect(rollLoot(t, seededRandom(1))).toContain('lordCore');
  });
});

describe('무기 특수 효과', () => {
  function armed(bow: string, rand = () => 0.01): World {
    const w = new World(createZoneMap('forest'), rand);
    w.player.autoAttack = false;
    w.player.level = 60;
    w.player.inventory.add(bow);
    w.player.inventory.equip(w.player.inventory.items[0].uid);
    w.player.refreshStats();
    const { x, y } = w.player.pos;
    w.monsters = [[2, 0], [3, 0.8], [3.2, -0.8], [2, 1.6], [2, -5]].map(([dx, dy]) => {
      const m = new Monster('dhole', { x: x + dx, y: y + dy });
      m.update = () => undefined;
      m.hp = 1e7;
      return m;
    });
    return w;
  }
  const basic = { ...IDLE, attack: true };

  it('폭염의 장궁은 기본 공격이 맞은 자리에서 터져 주위의 적에게만 피해를 주고, 연달아 터지지 않는다', () => {
    const w = armed('flameBow');
    const hits = w.monsters.map((m) => m.hitSerial);
    const events: WorldEvent[] = [];
    while (!events.some((e) => e.type === 'weaponEffect')) {
      w.update(DT, basic);
      events.push(...w.drainEvents());
    }
    const [target, ...rest] = w.monsters;
    expect(target.hitSerial - hits[0]).toBe(1);
    expect(rest.map((m) => m.hitSerial)).toEqual([1, 1, 1, 0]);
    const plain = rest[0].def;
    const dealt = 1e7 - rest[0].hp;
    expect(dealt).toBeGreaterThan(w.player.stats.attack * 0.5 - plain.defense);
    // 효과의 피해가 다시 효과를 부르지 않고, 재사용 시간을 지킨다.
    const more = run(w, 8, basic).filter((e) => e.type === 'weaponEffect');
    expect(more.length).toBeGreaterThan(3);
    expect(more.length).toBeLessThanOrEqual(Math.ceil(8 / WEAPON_EFFECTS.flameBurst.cooldown));
  });

  it('정해진 확률로만 일어나고, 무공이나 다른 활로는 일어나지 않는다', () => {
    const none = armed('flameBow', () => 0.6);
    expect(run(none, 5, basic).some((e) => e.type === 'weaponEffect')).toBe(false);
    expect(run(armed('bow3'), 5, basic).some((e) => e.type === 'weaponEffect')).toBe(false);
    const skill = armed('flameBow');
    skill.player.skills.learn('fullMoon');
    skill.player.skills.equip('fullMoon', 0);
    expect(run(skill, 1, { ...IDLE, slot: 0 }).some((e) => e.type === 'weaponEffect')).toBe(false);
  });

  it('백호의 장궁은 치명타일 때 같은 적에게 한 번 더 피해를 준다', () => {
    const w = armed('whiteTigerBow');
    const events = run(w, 3, basic);
    const extra = events.filter((e) => e.type === 'weaponEffect').length;
    expect(extra).toBeGreaterThan(1);
    expect(w.monsters.slice(1).every((m) => m.hitSerial === 0)).toBe(true);
  });

  it('바꿔 끼면 효과와 능력치가 함께 사라진다', () => {
    const w = armed('flameBow');
    const withBow = w.player.stats.attack;
    w.player.inventory.unequip('weapon');
    w.player.refreshStats();
    expect(withBow - w.player.stats.attack).toBe(38);
    expect(run(w, 4, basic).some((e) => e.type === 'weaponEffect')).toBe(false);
  });
});
