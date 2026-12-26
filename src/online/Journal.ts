import { MONSTERS, type MonsterType } from '../data/monsters';
import type { World, WorldLedger } from '../systems/World';
import { lootOf, type LedgerEvent, type Loot, type Ticket, type TicketSource } from './growth';

export type Tickets = Partial<Record<MonsterType, Ticket[]>>;

/** 기기에서 한 일을 순서대로 적고, 서버가 내려 준 전리품 표를 나눠 준다. 보내는 일은 OnlineGame이 맡는다. */
export class Journal implements WorldLedger, TicketSource {
  /** 아직 보내지 않은 일 */
  private events: LedgerEvent[] = [];
  no = 0;
  tickets: Tickets = {};
  /** 답을 기다리는 처치가 어디서 일어났는지 */
  readonly waiting = new Map<number, { type: MonsterType; pos: { x: number; y: number } }>();
  /** urgent면 묶어 두지 않고 곧 보낸다 */
  onRecord: (urgent: boolean) => void = () => undefined;

  constructor(private readonly world: World) {}

  record(e: LedgerEvent): void {
    this.events.push(e);
    this.onRecord(!ROUTINE.has(e[0]));
  }

  kill(type: MonsterType, pos: { x: number; y: number }): { no: number; loot: Loot[] | null; lucky: boolean } {
    const no = ++this.no;
    const normal = MONSTERS[type].rank === 'normal';
    const ticket = normal ? this.tickets[type]?.shift() : undefined;
    this.events.push(['kill', type, no, ticket?.id ?? -1]);
    if (!ticket) this.waiting.set(no, { type, pos: { ...pos } });
    this.onRecord(!ticket);
    return { no, loot: ticket ? lootOf(type, this.world.player.level, ticket) : null, lucky: ticket?.boss ?? false };
  }

  /** 지금까지 적은 것을 꺼낸다. */
  drain(): LedgerEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  take(type: MonsterType, id: number): Ticket | null {
    const list = this.tickets[type] ?? [];
    const at = list.findIndex((t) => t.id === id);
    return at < 0 ? null : list.splice(at, 1)[0];
  }

  /** 서버만 정할 수 있다 */
  roll(): null {
    return null;
  }

  get empty(): boolean {
    return this.events.length === 0;
  }

  /** 서버가 새로 연 표를 뒤에 붙인다. */
  addTickets(more: Tickets): void {
    for (const [type, list] of Object.entries(more) as [MonsterType, Ticket[]][]) (this.tickets[type] ??= []).push(...list);
  }
}
/** 모아 두었다가 보내도 되는 일 */
const ROUTINE = new Set<LedgerEvent[0]>(['kill', 'pick', 'gone', 'drink', 'sort']);
