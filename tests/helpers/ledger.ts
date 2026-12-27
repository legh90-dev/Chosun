import type { ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { ZONES } from '../../src/data/zones';
import { Journal } from '../../src/online/Journal';
import { Ledger, SeededTickets, cleanGrowth, loadGrowth, newPlay, type LedgerEvent, type PlayState } from '../../src/online/growth';
import { zoneDef } from '../../src/data/zones';
import { starterState } from '../../src/systems/roster';
import { restore, type Raw } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import { hero } from '../../tools/balance/simulate';
import { noAttributes } from '../../src/data/attributes';
import { seeded } from './archerTrace';

export const START = 1.8e12;
/** DB와 Edge Function 없이 서버의 장부만 흉내 낸다. 기록은 저장하듯 글자로 바꿨다가 다시 읽는다 */
export class FakeServer {
  state: Raw;
  play: PlayState;
  now = START;
  before = START;
  rejects: [string, unknown][] = [];
  last!: Ledger;
  constructor(state: Raw, readonly rand = seeded(77)) {
    this.state = cleanGrowth(JSON.parse(JSON.stringify(state)));
    this.play = newPlay('seed');
  }

  private open(): { ledger: Ledger; tickets: SeededTickets } {
    const play = JSON.parse(JSON.stringify(this.play)) as PlayState;
    let ledger: Ledger;
    const tickets = new SeededTickets(play, this.state.classId as ClassId, () => zoneDef(ledger.zone), this.rand);
    ledger = new Ledger(JSON.parse(JSON.stringify(this.state)), play, { now: this.now, before: this.before, rate: 1, tickets, rand: this.rand, strict: true });
    return { ledger, tickets };
  }

  tickets() {
    return this.open().tickets.open();
  }

  /** play.ts가 보고를 마치며 하는 상점 갱신 */
  restock(): void {
    const { ledger } = this.open();
    ledger.shop.refresh();
    this.state = JSON.parse(JSON.stringify(ledger.result()));
  }

  report(events: readonly unknown[]) {
    const { ledger, tickets } = this.open();
    const from = tickets.edge;
    const rejects = events.flatMap((e) => { const why = ledger.apply(e); return why ? [[why, e] as [string, unknown]] : []; });
    this.rejects.push(...rejects);
    const mark = ledger.mark;
    this.state = JSON.parse(JSON.stringify(ledger.result()));
    this.play = ledger.play;
    this.before = this.now;
    this.last = ledger;
    return { rejects, late: ledger.late, tickets: tickets.open(from), mark };
  }
}

/** 기기의 게임과 가짜 서버를 이어 붙여, 실제처럼 사냥하며 sec초마다 보고한다 */
export function playOnline(state: Raw, seed: number) {
  const server = new FakeServer(state);
  const world = new World(createZoneMap(ZONES[0].id), seeded(seed), () => server.now, { classId: state.classId as ClassId });
  if (!restore(world, server.state)) throw new Error('읽지 못함');
  loadGrowth(world, server.state);
  const journal = new Journal(world);
  journal.resetTickets(server.tickets());
  world.ledger = journal;
  world.player.record = (e) => journal.record(e);
  world.shop.askServer = () => undefined;
  world.expRates.server = 1;
  const sync = () => {
    const events: LedgerEvent[] = journal.drain();
    const answer = server.report(events);
    journal.addTickets(answer.tickets);
    for (const [no, loot] of answer.late) {
      const at = journal.waiting.get(no)!;
      journal.waiting.delete(no);
      world.dropLoot({ type: at.type, pos: at.pos, def: MONSTERS[at.type] }, no, loot);
    }
    return { events, ...answer };
  };
  const run = (sec: number, every = 20, each: (events: LedgerEvent[]) => void = () => undefined) => {
    for (let t = 0; t < sec; t += every) {
      for (let i = 0; i < every * 30; i++) {
        world.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
        if (!world.player.alive) { world.revivePlayer(); world.toggleAutoHunt(); }
      }
      world.drainEvents();
      server.now += every * 1000;
      each(sync().events);
    }
  };
  return { server, world, journal, sync, run };
}
import { MONSTERS } from '../../src/data/monsters';

export const starter = (classId: ClassId = 'archer'): Raw => starterState('시험', classId);
/** 그 레벨에 어울리는 장비와 무공을 갖춘 캐릭터의 기록 */
export function strong(classId: ClassId, level: number, zone?: Parameters<typeof hero>[5]): Raw {
  return snapshot(hero(classId, level, noAttributes(), 5, 'hero', zone));
}
import { snapshot } from '../../src/systems/save';
