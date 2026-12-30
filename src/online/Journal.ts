import { MONSTERS, type MonsterType } from '../data/monsters';
import type { SkillId } from '../data/skills';
import type { ZoneId } from '../data/zones';
import type { World, WorldLedger } from '../systems/World';
import { lootOf, type LedgerEvent, type Loot, type Ticket, type TicketSource } from './growth';

export type Tickets = Partial<Record<MonsterType, Ticket[]>>;

/** 기기에서 한 일을 순서대로 적고, 서버가 내려 준 전리품 표를 나눠 준다. 보내는 일은 OnlineGame이 맡는다. */
export class Journal implements WorldLedger, TicketSource {
  /** 아직 보내지 않은 일 */
  private events: LedgerEvent[] = [];
  /** 숙련은 무척 잦으므로 무공마다 횟수만 센다 */
  private readonly trained = new Map<string, Extract<LedgerEvent, ['train' | 'art', SkillId, ...unknown[]]>>();
  no = 0;
  tickets: Tickets = {};
  /** 몬스터마다 받아 본 가장 뒤의 표 */
  private readonly seen: Partial<Record<MonsterType, number>> = {};
  /** 답을 기다리는 처치가 어디서 일어났는지 */
  readonly waiting = new Map<number, { type: MonsterType; pos: { x: number; y: number }; zone: ZoneId | undefined }>();
  /** urgent면 묶어 두지 않고 곧 보낸다 */
  onRecord: (urgent: boolean) => void = () => undefined;

  constructor(private readonly world: World) {}

  record(e: LedgerEvent): void {
    if (e[0] === 'train' || e[0] === 'art') {
      const key = `${e[0]}/${e[1]}`;
      const sum = this.trained.get(key);
      if (sum) for (let i = 2; i < e.length; i++) (sum[i] as number) += e[i] as number;
      else this.trained.set(key, [...e]);
      return this.onRecord(false);
    }
    const urgent = !ROUTINE.has(e[0]);
    // 능력치가 달라질 수 있는 숙련은 그것을 보고 정하는 일보다 먼저 적는다.
    if (urgent) this.settle();
    this.events.push(e);
    this.onRecord(urgent);
  }

  private settle(): void {
    this.events.push(...this.trained.values());
    this.trained.clear();
  }

  kill(type: MonsterType, pos: { x: number; y: number }): { no: number; loot: Loot[] | null; lucky: boolean } {
    const no = ++this.no;
    const normal = MONSTERS[type].rank === 'normal';
    const ticket = normal ? this.tickets[type]?.shift() : undefined;
    this.events.push(['kill', type, no, ticket?.id ?? -1]);
    if (!ticket) this.waiting.set(no, { type, pos: { ...pos }, zone: this.world.zone?.id });
    this.onRecord(!ticket);
    return { no, loot: ticket ? lootOf(type, this.world.player.level, this.world.zone!, ticket) : null, lucky: ticket?.boss ?? false };
  }

  /** 지금까지 적은 것을 꺼낸다. */
  drain(): LedgerEvent[] {
    this.settle();
    const { events } = this;
    this.events = [];
    return events;
  }

  /** 아직 꺼내지 않은 일 */
  peek(): LedgerEvent[] {
    return [...this.events, ...this.trained.values()];
  }

  take(type: MonsterType, id: number): Ticket | null {
    const list = this.tickets[type] ?? [];
    const at = list.findIndex((t) => t.id === id);
    if (at >= 0) return list.splice(at, 1)[0];
    // 버린 표로 이미 잡은 것이 아직 서버에 닿지 않았다. 그 표가 다시 와도 두 번 쓰지 않는다.
    if (id >= 0) this.seen[type] = Math.max(this.seen[type] ?? -1, id);
    return null;
  }

  /** 서버만 정할 수 있다 */
  roll(): null {
    return null;
  }

  get empty(): boolean {
    return this.events.length === 0 && this.trained.size === 0;
  }

  /** 서버가 새로 연 표를 뒤에 붙인다. */
  addTickets(more: Tickets): void {
    // 가 본 사냥터로 돌아오면 이미 가진 표가 다시 올 수 있다.
    for (const [type, list] of Object.entries(more) as [MonsterType, Ticket[]][]) {
      (this.tickets[type] ??= []).push(...list.filter((t) => t.id > (this.seen[type] ?? -1)));
      this.see(type, list);
    }
  }

  /** 가진 표를 모두 새로 받는다. */
  resetTickets(all: Tickets): void {
    this.tickets = {};
    // 함께 버린 다른 사냥터의 표는 그곳에 돌아갔을 때 다시 받아야 한다.
    for (const type of Object.keys(this.seen) as MonsterType[]) if (!all[type]) delete this.seen[type];
    for (const [type, list] of Object.entries(all) as [MonsterType, Ticket[]][]) {
      this.tickets[type] = [...list];
      this.see(type, list);
    }
  }

  private see(type: MonsterType, list: readonly Ticket[]): void {
    this.seen[type] = Math.max(this.seen[type] ?? -1, ...list.map((t) => t.id));
  }
}
/** 모아 두었다가 보내도 되는 일 */
const ROUTINE = new Set<LedgerEvent[0]>(['kill', 'pick', 'lost', 'gone', 'drink', 'sort']);
