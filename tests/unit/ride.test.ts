import { describe, expect, it } from 'vitest';
import { REACHES, TOLL, TOLL_SEAT, fareOf, kmBetween, reachOf } from '../../src/data/fares';
import { createZoneMap } from '../../src/data/gameMap';
import { MONSTERS } from '../../src/data/monsters';
import { areaOf } from '../../src/data/worldMap';
import { ZONES, type ZoneId } from '../../src/data/zones';
import { carryOver, crossSeconds, newPlay } from '../../src/online/growth';
import { ITEMS } from '../../src/data/items';
import { PLAYER } from '../../src/data/player';
import { SKILLS } from '../../src/data/skills';
import { LocalTown } from '../../src/systems/localTown';
import { RIDE_WAYS, checkRide, isRideWay } from '../../src/systems/ride';
import { starterState } from '../../src/systems/roster';
import { World } from '../../src/systems/World';
import { FakeServer } from '../helpers/ledger';

const IDS = ZONES.map((z) => z.id);
const pairs = IDS.flatMap((from) => IDS.filter((to) => to !== from).map((to): [ZoneId, ZoneId] => [from, to]));

describe('이동 비용', () => {
  it('거리를 재는 자리가 팔도 지도의 고을과 같다(한양은 종로)', () => {
    for (const id of IDS) expect([id, ...TOLL_SEAT[id]]).toEqual([id, ...(areaOf(id)!.seat?.at ?? [126.98, 37.57])]);
  });
  it('멀수록 비싸고, 가는 길과 오는 길의 거리는 같다', () => {
    for (const [from, to] of pairs) {
      expect(kmBetween(from, to)).toBeCloseTo(kmBetween(to, from), 6);
      expect(fareOf(from, to)).toBe(TOLL[to] * reachOf(from, to).times);
      expect(Number.isInteger(fareOf(from, to)) && fareOf(from, to) > 0).toBe(true);
    }
    expect(new Set(pairs.map((p) => reachOf(...p).id)).size).toBe(REACHES.length);
  });
  it('레벨이 높은 사냥터일수록 삯이 비싸다', () => {
    const tolls = IDS.map((id) => TOLL[id]);
    expect(tolls).toEqual([...tolls].sort((a, b) => a - b));
  });
  it('가장 비싼 길도 그 사냥터의 보통 몬스터 서른 마리의 골드다', () => {
    for (const [from, to] of pairs) {
      const gold = ZONES.find((z) => z.id === to)!.monsters.map(({ type }) => (MONSTERS[type].gold[0] + MONSTERS[type].gold[1]) / 2);
      expect(fareOf(from, to) / (gold.reduce((a, b) => a + b, 0) / gold.length)).toBeLessThan(30);
    }
  });
});

describe('지도에서 바로 떠나기', () => {
  const start = (gold: number) => {
    const world = new World(createZoneMap('forest'));
    world.player.gold = gold;
    let kept = 0;
    return { world, town: new LocalTown(world, null, () => void kept++), kept: () => kept };
  };
  const fare = fareOf('forest', 'coast');

  it('삯과 똑같은 골드가 있으면 떠나고 0냥이 남는다', async () => {
    const { world, town } = start(fare);
    expect(await town.ride('coast', fare)).toEqual({ result: 'ok' });
    expect([world.zone!.id, world.player.gold]).toEqual(['coast', 0]);
  });
  it('한 냥이라도 모자라거나 값이 다르거나 없는 곳이면 그대로 있고 골드도 그대로다', async () => {
    const { world, town, kept } = start(fare - 1);
    expect(await town.ride('coast', fare)).toEqual({ result: 'gold' });
    for (const [to, price, why] of [['coast', 0, 'changed'], ['coast', -fare, 'changed'], ['coast', fare - 1, 'changed'], ['forest', 0, 'same'], ['jeju', 0, 'closed'], ['cheongun', 0, 'closed']] as const) {
      expect(await town.ride(to as ZoneId, price)).toEqual({ result: why });
    }
    expect([world.zone!.id, world.player.gold, kept()]).toEqual(['forest', fare - 1, 0]);
  });
  it('숫자가 아닌 값과 글자가 아닌 곳은 받지 않는다', () => {
    const { world } = start(1e9);
    for (const price of [undefined, null, '500', Number.NaN, {}]) expect(checkRide(world.player, 'forest', 'coast', price)).toBe('changed');
    for (const to of [undefined, null, 3, {}, '__proto__']) expect(checkRide(world.player, 'forest', to, 0)).toBe('closed');
  });
  it('서버의 장부는 골드와 있는 곳을 함께 바꾸고, 삯을 쓴 기록을 남긴다', () => {
    const server = new FakeServer({ ...starterState('홍길동', 'archer'), gold: fare + 7 });
    server.report([]);
    const ledger = server.last;
    expect(ledger.ride('coast', fare)).toBe('ok');
    expect([ledger.zone, ledger.player.gold]).toEqual(['coast', 7]);
    expect(JSON.stringify(ledger.changes)).toContain(`${-fare}`);
    expect(ledger.ride('forest', fareOf('coast', 'forest'))).toBe('gold');
    expect([ledger.zone, ledger.player.gold]).toEqual(['coast', 7]);
  });
});

describe('걸어서 넘었다는 보고', () => {
  const at = (zone: ZoneId, wait = 0) => {
    const server = new FakeServer({ ...starterState('홍길동', 'archer'), zone });
    server.now += wait * 1000;
    return { server, walk: (...to: ZoneId[]) => server.report(to.map((z) => ['zone', z])).rejects.map(([why]) => why) };
  };
  it('이웃한 사냥터로만 갈 수 있다. 오래 기다려도 먼 곳은 안 된다', () => {
    for (const from of ZONES) for (const to of ZONES) if (from !== to) {
      const near = Math.abs(ZONES.indexOf(from) - ZONES.indexOf(to)) === 1;
      const { server, walk } = at(from.id, 170);
      expect([from.id, to.id, walk(to.id)]).toEqual([from.id, to.id, near ? [] : ['zone']]);
      expect(server.state.zone).toBe(near ? to.id : from.id);
    }
  });
  it('한꺼번에 여러 사냥터를 지날 수 없고, 보고를 잘게 나누어도 걷는 시간만큼만 간다', () => {
    const { server, walk } = at('forest');
    expect(walk(...IDS.slice(1)).length).toBeGreaterThanOrEqual(7);
    const s = at('forest').server;
    let sec = 0;
    while (s.state.zone !== 'hellgate' && sec < 600) { s.now += 500; sec += 0.5; s.report([['zone', IDS[IDS.indexOf(s.state.zone as ZoneId) + 1]]]); }
    expect(sec).toBeGreaterThan(ZONES.slice(0, -1).reduce((a, z) => a + crossSeconds(z), 0) - 21);
    expect(server.state.gold).toBe(at('forest').server.state.gold);
  });
  it('다시 들어와도 걷는 시간을 새로 받지 못한다', () => {
    const { server, walk } = at('forest');
    walk('field', 'valley');
    const again = newPlay('b');
    carryOver(server.play, again, server.now);
    expect(again.walk!.left).toBeLessThanOrEqual(server.play.walk!.left);
    server.play = again;
    expect(walk('blackwood')).toEqual(['soon']);
  });
  it('끊긴 동안 밀린 이동을 나누어 보내도 걸은 만큼은 모두 인정한다', () => {
    const { server, walk } = at('forest', 150);
    expect(walk('field', 'valley', 'blackwood')).toEqual([]);
    server.now += 200;
    expect(walk('stronghold', 'coast', 'graves', 'wraithvale')).toEqual([]);
  });
  it('가장 빠른 신을 신고 돌진을 되풀이해도 서버가 셈하는 것보다 빨리 가로지를 수 없다', () => {
    const shoes = Math.max(...[...ITEMS.values()].flatMap((i) => (i.type === 'equipment' ? [i.stats.moveSpeed ?? 0] : [])));
    const dashes = Object.values(SKILLS).flatMap((s) => (s.effect?.kind === 'dash' ? [Math.max(...[s.effect.distance].flat()) / Math.min(...[s.cooldown].flat())] : []));
    // 신 말고도 이동속도가 붙는 것이 생길 수 있어 두 배로 본다.
    const top = PLAYER.speed * (1 + shoes * 2) + Math.max(0, ...dashes);
    for (const z of ZONES) expect(Math.hypot(z.terrain.entrance.x - z.terrain.exit.x, z.terrain.entrance.y - z.terrain.exit.y) - 7).toBeGreaterThan(crossSeconds(z) * top);
  });
  it('가장 빠른 신을 신고 두 사냥터의 문을 쉬지 않고 오가도 거절당하지 않는다', () => {
    const shoes = Math.max(...[...ITEMS.values()].flatMap((i) => (i.type === 'equipment' ? [i.stats.moveSpeed ?? 0] : [])));
    for (const low of [0, 8]) {
      const world = new World(createZoneMap(IDS[low]));
      const server = new FakeServer({ ...starterState('홍길동', 'archer'), zone: IDS[low] });
      // 가장 좋은 신의 두 배로 빠르다. 그림을 불러오는 시간도 없는 것으로 친다.
      Object.defineProperty(world.player, 'stats', { value: { ...world.player.stats, moveSpeed: shoes * 2 } });
      let crossed = 0;
      let sec = 0;
      // 아래 사냥터의 출구와 위 사냥터의 입구 사이만 오간다. 처음 한 번은 출구 앞에서 시작한다.
      world.player.pos = { ...world.map.exitStart! };
      server.play.walk = { left: 20, top: true };
      for (; crossed < 80 && sec < 400; sec += 1 / 30) {
        const up = world.zone!.id === IDS[low];
        const to = world.map.portals!.find((p) => p.to === IDS[up ? low + 1 : low])!;
        const d = { x: to.pos.x - world.player.pos.x, y: to.pos.y - world.player.pos.y };
        const n = Math.hypot(d.x, d.y) || 1;
        for (const m of world.monsters) m.hp = 0;
        world.player.hp = world.player.maxHp;
        world.update(1 / 30, { move: n > 0.3 ? { x: d.x / n, y: d.y / n } : { x: 0, y: 0 }, attack: false, skill: false, slot: null });
        server.now += 1000 / 30;
        for (const e of world.drainEvents()) if (e.type === 'portal') {
          expect(world.travel(e.to as ZoneId)).toBe('ok');
          expect([crossed, server.report([['zone', e.to]]).rejects]).toEqual([crossed, []]);
          crossed++;
        }
      }
      expect([low, crossed]).toEqual([low, 80]);
      expect(server.play.walk!.left, `${IDS[low]}: 한 번에 ${(sec / crossed).toFixed(2)}초`).toBeGreaterThan(15);
    }
  }, 30000);
  it('서버가 적는 이동 기록에 수단과 걸은 횟수가 남고, 모르는 수단은 적지 않는다', () => {
    const { server, walk } = at('forest', 60);
    walk('field', 'forest', 'field', 'coast');
    expect(server.last.changes.walks).toEqual({ 'forest>field': 2, 'field>forest': 1 });
    expect(at('forest').server.report([]).rejects).toEqual([]);
    expect(RIDE_WAYS.every(isRideWay) && [undefined, null, 3, {}, '', 'MAP', '__proto__'].every((v) => !isRideWay(v))).toBe(true);
  });
  it('마을에서 삯을 내고 다른 사냥터로 떠날 수 있다', async () => {
    const world = new World(createZoneMap('forest'));
    world.player.gold = 1000;
    world.goTown();
    expect(await new LocalTown(world, null, () => undefined).ride('field', fareOf('forest', 'field'))).toEqual({ result: 'ok' });
    expect([world.inTown, world.zone!.id, world.previousZone, world.player.gold]).toEqual([false, 'field', 'forest', 700]);
  });
});
