import { MONSTERS, type MonsterType } from '../data/monsters';
import type { PedlarResult, PedlarView } from '../data/pedlar';
import type { ForgeResult } from '../systems/forge';
import { isObject, type Raw } from '../systems/save';
import type { World } from '../systems/World';
import { ApiError } from './api';
import { MAX_BATCHES, MAX_EVENTS, Ledger, RULES, growthMark, loadGrowth, newPlay, type LedgerEvent, type Loot, type PlayState } from './growth';
import { Journal, type Tickets } from './Journal';
import type { MoveResult, StorageMove, StoredItem } from './storage';

export interface Entered { session: string; now: number; rate: number; state: Raw; tickets: Tickets }
interface Answer {
  seq: number;
  now: number;
  rate: number;
  /** 표 없이 잡은 것의 전리품 */
  late: [no: number, loot: Loot[]][];
  tickets?: Tickets;
  shop?: Raw;
  /** 기기와 서버의 기록이 다를 때 오는 서버의 기록 전체 */
  full?: { state: Raw; tickets: Tickets; ground: PlayState['ground']; boss: MonsterType | null; no: number };
  refused?: boolean;
}
export interface StorageAnswer { result: MoveResult; storage: StoredItem[] }
export interface ForgeAnswer { result: ForgeResult; success: boolean; level: number }
export interface PedlarBuy { period: number; slot: number; count: number; price: number }
export interface PedlarAnswer { result: PedlarResult; pedlar: PedlarView }
type Work = { op: 'storage'; moves: readonly StorageMove[] } | { op: 'forge'; uid: number; level: number } | ({ op: 'pedlar' } & Partial<PedlarBuy>);
interface Batch { n: number; events: LedgerEvent[]; at: number }
export type Connection = 'ok' | 'waiting' | 'paused';
/** lost는 더 할 수 없게 된 까닭 */
export type LostReason = 'taken_over' | 'signed_out' | 'suspended' | 'missing' | 'rejected' | 'update';

/** 사냥 보고를 모아 보내는 간격(ms) */
const EVERY = 20_000;
/** 바로 알려야 하는 일도 이보다 잦게 보내지 않는다 */
const SOON = 1200;
const RETRY = 5000;
/** 이만큼 답을 받지 못하면 사냥을 멈춘다. 서버가 인정하는 시간(growth.ts의 MAX_CREDIT)보다 짧아야 한다 */
export const PAUSE_AFTER = 100_000;
const LOW_TICKETS = 12;
/** 창고나 강화, 구매의 답을 잃었을 때 같은 요청을 다시 묻는 횟수와 간격(ms) */
const ASKS = 3;
const ASK_AGAIN = 1500;

/** 플레이하는 캐릭터 하나와 서버를 잇는다. 한 일을 번호를 붙여 보내고, 다르면 서버의 기록으로 맞춘다. */
export class PlayLink {
  readonly journal: Journal;
  private seq = 0;
  private acked = 0;
  /** 아직 처리됐다는 답을 받지 못한 보고 */
  private queue: Batch[] = [];
  private settings = '';
  private settingsSent = '';
  private due = Infinity;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> | null = null;
  private lastSent = 0;
  private lastAsk = 0;
  private stopped = false;
  /** 끝내 답을 받지 못해 처리됐는지 모르는 일. 다음 일에 앞서 같은 번호로 다시 묻는다 */
  private unsure: (Work & { request: string }) | null = null;
  dead = false;
  /** 서버 시각 - 기기 시각 */
  offset: number;
  onConnection: (state: Connection) => void = () => undefined;
  onLost: (reason: LostReason) => void = () => undefined;
  /** 서버가 받지 않은 일이 있어 되돌렸을 때 */
  onRefused: () => void = () => undefined;

  constructor(
    private readonly world: World,
    private readonly character: string,
    private readonly entered: Entered,
    private readonly call: (body: object, keepalive: boolean) => Promise<unknown>,
    private readonly now: () => number,
  ) {
    this.offset = entered.now - now();
    loadGrowth(world, entered.state);
    this.journal = new Journal(world);
    this.journal.resetTickets(entered.tickets);
    this.journal.onRecord = (urgent) => this.schedule(urgent || this.shortOfTickets ? SOON : EVERY);
    world.ledger = this.journal;
    world.player.record = (e) => this.journal.record(e);
    world.expRates.server = entered.rate;
    world.shop.askServer = () => {
      if (this.now() - this.lastAsk < EVERY) return;
      this.lastAsk = this.now();
      this.seal(true);
      this.schedule(SOON);
    };
    this.lastSent = now();
  }

  /** 답이 너무 오래 없어 사냥을 멈춰야 하는지 */
  get paused(): boolean {
    return this.queue.length > 0 && this.now() - this.queue[0].at > PAUSE_AFTER;
  }

  private get shortOfTickets(): boolean {
    return (this.world.zone?.monsters ?? []).some(({ type }) => (this.journal.tickets[type]?.length ?? 0) < LOW_TICKETS);
  }

  /** 자동사냥 설정처럼 성장이 아닌 것. 바뀌었을 때만 보낸다 */
  keepSettings(state: Raw): void {
    const skills = isObject(state.skills) ? state.skills : {};
    this.settings = JSON.stringify({ auto: state.auto, potions: state.potions, autoUse: Object.fromEntries(Object.entries(skills).map(([id, s]) => [id, isObject(s) && s.autoUseEnabled !== false])) });
    if (this.settingsSent === '') this.settingsSent = this.settings;
    else if (this.settings !== this.settingsSent) this.schedule(EVERY);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private schedule(gap: number): void {
    if (this.dead || this.stopped) return;
    const at = Math.max(this.now(), this.lastSent + gap);
    if (at >= this.due) return;
    this.due = at;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.due = Infinity;
      void this.send();
    }, at - this.now());
  }

  /** 지금까지 한 일을 번호 붙은 보고 하나로 묶는다. 한 번 붙인 번호와 내용은 바꾸지 않는다. */
  private seal(force = false): void {
    if (!force && this.journal.empty && this.settings === this.settingsSent) return;
    this.settingsSent = this.settings;
    this.queue.push({ n: ++this.seq, events: this.journal.drain(), at: this.now() });
  }

  private send(): Promise<void> {
    if (this.dead || this.stopped) return Promise.resolve();
    // 앞의 답이 오면 이어서 보낸다.
    if (this.sending) return this.sending;
    this.seal();
    if (this.queue.length === 0) return Promise.resolve();
    const sent = this.deliver(false).finally(() => {
      if (this.sending === sent) this.sending = null;
      if (this.queue.length > 0) this.schedule(RETRY);
      else if (!this.journal.empty) this.schedule(EVERY);
    });
    return (this.sending = sent);
  }

  /**
   * 지금 밀려 있는 것을 앞에서부터 요청 하나에 담을 수 있는 만큼씩, 앞의 답을 확인하며 보낸다.
   * 평소에는 요청 하나로 끝난다. 실패하면 멈추고, 처리됐다는 답을 받지 못한 것만 다음에 다시 보낸다.
   */
  private async deliver(keepalive: boolean): Promise<void> {
    const last = this.seq;
    while (await this.exchange(keepalive)) {
      if (!this.queue.length || this.queue[0].n > last) return;
      // 답을 기다리는 동안 한 일까지 묶어야 마지막 요청에서 견주는 셈이 맞는다.
      this.seal();
    }
  }

  /** 요청 하나에 담을 만큼 앞에서부터 고른다 */
  private portion(): Batch[] {
    let [n, events] = [0, 0];
    while (n < this.queue.length && n < MAX_BATCHES && (n === 0 || events + this.queue[n].events.length <= MAX_EVENTS)) events += this.queue[n++].events.length;
    return this.queue.slice(0, n);
  }

  /** 요청 하나를 보낸다. 서버가 처리한 데까지 나아갔으면 true */
  private async exchange(keepalive: boolean): Promise<boolean> {
    this.lastSent = this.now();
    const known = this.acked;
    const batches = this.portion();
    const more = batches.length < this.queue.length;
    const body = { op: 'report', v: RULES, character: this.character, session: this.entered.session, known, batches: batches.map(({ n, events }) => ({ n, events })), ...(more ? { more } : {}), mark: growthMark(this.world, this.world.zone!.id), settings: this.settings ? JSON.parse(this.settings) as object : null };
    try {
      const answer = await this.call(body, keepalive) as Answer;
      if (this.dead || this.stopped) return false;
      this.offset = answer.now - this.now();
      this.accept(answer, known);
      this.onConnection('ok');
      return this.acked > known;
    } catch (e) {
      if (!this.dead && !this.stopped && !this.fail(e)) this.onConnection(this.paused ? 'paused' : 'waiting');
      return false;
    }
  }

  /** 다시 해 볼 수 없는 실패면 끝내고 true */
  private fail(e: unknown): boolean {
    const code = e instanceof ApiError ? e.code : 'server';
    if (!(e instanceof ApiError)) console.error(e);
    if (code === 'network' || code === 'slow' || code === 'busy') return false;
    this.dead = true;
    this.onLost(code === 'taken_over' || code === 'signed_out' || code === 'suspended' || code === 'missing' || code === 'update' ? code : 'rejected');
    return true;
  }

  /** 계정 공유 창고를 보거나(moves가 빔) 옮긴다. */
  async storage(moves: readonly StorageMove[]): Promise<StorageAnswer> {
    const { result, storage } = await this.trade<StorageAnswer>({ op: 'storage', moves }, moves.length > 0);
    return { result, storage };
  }

  /** 장비를 한 번 강화한다. level은 화면에서 본 단계다 */
  async forge(uid: number, level: number): Promise<ForgeAnswer> {
    const { result, success, level: to } = await this.trade<ForgeAnswer>({ op: 'forge', uid, level }, true);
    return { result, success, level: to };
  }

  /** 보따리상의 상품을 보거나(buy가 null) 산다. */
  async pedlar(buy: PedlarBuy | null): Promise<PedlarAnswer> {
    const { result, pedlar } = await this.trade<PedlarAnswer>({ op: 'pedlar', ...buy }, buy !== null);
    return { result, pedlar };
  }

  /**
   * 서버가 바로 처리해야 하는 일(창고, 강화, 구매)을 맡긴다. 기기는 돌려받은 기록으로 맞출 뿐이다. changes는 무언가 바뀌는 일인지.
   * 그때까지 한 일을 먼저 보내고, 답이 올 때까지 다른 보고를 보내지 않는다. 끝내 답이 없으면 ApiError를 던진다.
   */
  private async trade<T>(work: Work, changes: boolean): Promise<T> {
    while (this.sending) await this.sending;
    if (changes) await this.send();
    if (this.dead || this.stopped) throw new ApiError('signed_out');
    if (changes && this.queue.length > 0) throw new ApiError('network');
    // 다른 일이 먼저 자리를 잡았으면 그다음에 한다.
    if (this.sending) return this.trade(work, changes);
    const done = (async () => {
      if (this.unsure) await this.askTrade(this.unsure, true);
      return this.askTrade<T>({ ...work, request: crypto.randomUUID() }, changes);
    })();
    const held = done.then(() => undefined, () => undefined).finally(() => {
      if (this.sending === held) this.sending = null;
      if (this.queue.length > 0 || !this.journal.empty) this.schedule(EVERY);
    });
    this.sending = held;
    return done;
  }

  private async askTrade<T>(ask: Work & { request: string }, changes: boolean): Promise<T> {
    if (changes) this.unsure = ask;
    for (let i = 1; ; i++) {
      try {
        const answer = await this.call({ v: RULES, character: this.character, session: this.entered.session, ...ask }, false) as Answer & T;
        if (changes) this.unsure = null;
        if (answer.full && !this.dead && !this.stopped) {
          this.offset = answer.now - this.now();
          this.accept(answer, this.acked);
        }
        return answer;
      } catch (e) {
        if (this.dead || this.stopped || this.fail(e) || i >= ASKS) throw e instanceof ApiError ? e : new ApiError('server');
        await new Promise((done) => setTimeout(done, ASK_AGAIN));
      }
    }
  }

  private accept(answer: Answer, known: number): void {
    // 창을 닫으며 겹쳐 보낸 것의 답은 순서가 바뀌어 올 수 있다. 이미 반영한 것은 버린다.
    if (answer.full ? answer.seq < this.acked : known !== this.acked) return;
    this.acked = answer.seq;
    this.queue = this.queue.filter((b) => b.n > answer.seq);
    this.world.expRates.server = answer.rate;
    if (answer.full) return this.adopt(answer, answer.full);
    this.journal.addTickets(answer.tickets ?? {});
    for (const [no, loot] of answer.late) this.arrive(no, loot);
    if (answer.shop) this.world.loadShop(answer.shop);
  }

  /** 답을 기다리던 처치의 전리품을 떨어뜨린다. 그사이 사냥터를 옮겼거나 마을로 갔으면 발밑에 놓는다. */
  private arrive(no: number, loot: readonly (Loot | null)[]): void {
    const at = this.journal.waiting.get(no);
    if (!at) return;
    this.journal.waiting.delete(no);
    this.world.dropLoot({ type: at.type, pos: at.zone === this.world.zone?.id && !this.world.inTown ? at.pos : { ...this.world.player.pos }, def: MONSTERS[at.type] }, no, loot);
  }

  /** 서버의 기록을 받아들이고, 아직 보내지 않았거나 답을 받지 못한 일만 그 위에 다시 적용한다. */
  private adopt({ refused, rate, now }: Answer, full: NonNullable<Answer['full']>): void {
    const { world, journal } = this;
    journal.resetTickets(full.tickets);
    journal.no = Math.max(journal.no, full.no);
    const play: PlayState = { ...newPlay(''), no: full.no, ground: full.ground };
    play.boss.active = full.boss;
    const ledger = new Ledger(full.state, play, { now, before: now, rate, tickets: journal, rand: Math.random, strict: false });
    let failed = refused === true;
    for (const e of [...this.queue.flatMap((b) => b.events), ...journal.peek()]) if (ledger.apply(e)) failed = true;
    if (ledger.zone !== world.zone?.id) throw new ApiError('rejected');
    loadGrowth(world, ledger.result());
    const ground = new Map(ledger.play.ground);
    world.keepDrops((no, i) => ground.get(no)?.[i] ?? null);
    for (const no of [...journal.waiting.keys()]) if (no <= full.no) this.arrive(no, ground.get(no) ?? []);
    if (!ledger.play.boss.active) world.dismissBoss();
    if (failed) this.onRefused();
  }

  /** 지금까지의 일이 모두 서버에 남았으면 true */
  async flush(): Promise<boolean> {
    await this.sending;
    for (let i = 0; i < 3 && !this.dead && !(this.journal.empty && this.queue.length === 0 && this.settings === this.settingsSent); i++) await this.send();
    return this.queue.length === 0 && this.journal.empty && !this.dead;
  }

  /** 창을 닫거나 다른 앱으로 넘어가는 순간. 답을 기다리지 않고 보낸다. */
  hurry(): void {
    if (this.dead || this.stopped) return;
    this.seal();
    if (this.queue.length > 0) void this.deliver(true).then(() => this.queue.length > 0 && this.schedule(RETRY));
  }
}
