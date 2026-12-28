import type { LedgerEvent } from './growth';

/** collecting은 아직 모으는 중, waiting은 보낼 차례, sent는 보냈으나 답을 받지 못함, refused는 되살릴 수 없음 */
export type ReportStatus = 'collecting' | 'waiting' | 'sent' | 'refused';
/** 서버가 처리했다는 답을 받지 못한 보고 하나 */
export interface Report {
  /** 접속 번호:보고 번호. 서버가 두 번 처리하지 않으려고 쓰는 (캐릭터, 접속, 번호)와 같은 것이다 */
  id: string;
  account: string;
  character: string;
  session: string;
  n: number;
  /** 첫 일을 적은 때(ms, 기기 시각) */
  at: number;
  events: LedgerEvent[];
  status: ReportStatus;
  tries: number;
  /** 되살리려 할 때 서버가 처리하다 실패한 횟수 */
  broken?: number;
  /** refused가 된 까닭과 때 */
  why?: string;
  refusedAt?: number;
}
export interface ReportStore {
  list(): Promise<Report[]>;
  /** 모두 되거나 모두 안 된다 */
  write(puts: readonly Report[], drops: readonly string[]): Promise<void>;
}

/** 잇따라 적을 때의 간격(ms). 무공이 맞을 때마다 쓰지 않게 하며, 갑자기 꺼지면 많아야 이만큼을 잃는다 */
const GAP = 200;
/** 되살리지 못한 기록을 남겨 두는 기간(ms) */
const KEEP_REFUSED = 14 * 86_400_000;
/** 이만큼 잇따라 쓰지 못하면 이 기기에는 적지 않는다 */
const GIVE_UP = 3;
const OPEN_TIMEOUT = 3000;

/** 이 브라우저의 IndexedDB. 쓸 수 없으면 null */
export function indexedStore(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<ReportStore | null> {
  return new Promise((done) => {
    // 사생활 보호 창처럼 답이 없는 브라우저에서도 게임은 시작해야 한다.
    const timer = setTimeout(() => done(null), OPEN_TIMEOUT);
    const finish = (store: ReportStore | null) => { clearTimeout(timer); done(store); };
    try {
      if (!factory) return finish(null);
      const ask = factory.open('chosun-online', 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore('reports', { keyPath: 'id' });
      ask.onerror = ask.onblocked = () => finish(null);
      ask.onsuccess = () => {
        const db = ask.result;
        db.onversionchange = () => db.close();
        const run = <T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T> | void) => new Promise<T>((ok, no) => {
          const tx = db.transaction('reports', mode);
          const got = act(tx.objectStore('reports'));
          tx.oncomplete = () => ok((got ? got.result : undefined) as T);
          tx.onabort = tx.onerror = () => no(tx.error);
        });
        finish({
          list: () => run<Report[]>('readonly', (s) => s.getAll()),
          write: (puts, drops) => run<void>('readwrite', (s) => {
            for (const id of drops) s.delete(id);
            for (const r of puts) s.put(r);
          }),
        });
      };
    } catch {
      finish(null);
    }
  });
}

/**
 * 서버의 답을 받지 못한 보고를 이 기기에 남겨 둔다. 갑자기 꺼져도 다음에 들어올 때 서버로 보낼 수 있다.
 * 보상을 정하지는 않는다. 되살린 것도 서버가 평소의 보고와 똑같이 다시 계산한다.
 */
export class Outbox {
  private puts = new Map<string, Report>();
  private drops = new Set<string>();
  /** 아직 모으는 중인 보고. 쓰는 순간의 내용으로 적는다 */
  private open: (() => Report) | null = null;
  private writing: Promise<void> | null = null;
  private failed = 0;

  constructor(private store: ReportStore | null, readonly account: string, private readonly now: () => number = Date.now) {}

  get working(): boolean {
    return this.store !== null;
  }

  collect(open: () => Report): void {
    this.open = open;
    void this.pump();
  }

  /** 묶은 보고를 적는다. 모으던 것과 번호가 같으면 그것을 갈음한다 */
  save(reports: readonly Report[]): void {
    this.open = null;
    this.queue(reports);
  }

  /** 보낸 것처럼 상태만 바뀐 것을 적는다. 모으던 것은 그대로 둔다 */
  update(reports: readonly Report[]): void {
    this.queue(reports);
  }

  private queue(reports: readonly Report[]): void {
    for (const r of reports) {
      this.drops.delete(r.id);
      this.puts.set(r.id, { ...r });
    }
    void this.pump();
  }

  drop(ids: readonly string[]): void {
    for (const id of ids) {
      this.puts.delete(id);
      this.drops.add(id);
    }
    void this.pump();
  }

  /** 모으던 것을 더 적지 않는다 */
  halt(): void {
    this.open = null;
  }

  /** 되살릴 수 없는 것은 지우지 않고 까닭을 붙여 둔다 */
  refuse(reports: readonly Report[], why: string): void {
    if (!reports.length) return;
    console.warn('서버가 받지 않은 사냥 기록', why, reports.map((r) => r.id));
    this.update(reports.map((r) => ({ ...r, status: 'refused', why, refusedAt: this.now() })));
  }

  private pump(): Promise<void> {
    if (!this.store) {
      this.puts.clear();
      this.drops.clear();
      this.open = null;
      return Promise.resolve();
    }
    return (this.writing ??= this.work().finally(() => (this.writing = null)));
  }

  private async work(): Promise<void> {
    while (this.store && (this.open || this.puts.size || this.drops.size)) {
      const [open, puts, drops] = [this.open, this.puts, this.drops];
      [this.open, this.puts, this.drops] = [null, new Map(), new Set()];
      try {
        await this.store.write([...puts.values(), ...(open ? [open()] : [])], [...drops]);
        this.failed = 0;
      } catch (e) {
        // 그사이 새로 적은 것이 있으면 그것이 먼저다.
        for (const [id, r] of puts) if (!this.puts.has(id) && !this.drops.has(id)) this.puts.set(id, r);
        for (const id of drops) if (!this.puts.has(id)) this.drops.add(id);
        this.open ??= open;
        if (++this.failed >= GIVE_UP) {
          console.warn('이 기기에 사냥 기록을 적어 둘 수 없습니다', e);
          this.store = null;
          return;
        }
      }
      await new Promise((done) => setTimeout(done, GAP));
    }
  }

  /** 이 계정이 그 캐릭터로 하고 답을 받지 못한 것. 다른 계정이나 캐릭터의 것은 건드리지 않는다. 오래된 것부터 접속마다 묶는다 */
  async pending(character: string): Promise<Report[][]> {
    while (this.writing) await this.writing;
    if (!this.store) return [];
    let all: Report[];
    try {
      all = await this.store.list();
    } catch {
      return [];
    }
    this.drop(all.filter((r) => r.status === 'refused' && this.now() - (r.refusedAt ?? 0) > KEEP_REFUSED).map((r) => r.id));
    const mine = all.filter((r) => r.account === this.account && r.character === character && r.status !== 'refused');
    const sessions = [...new Set(mine.map((r) => r.session))].map((s) => mine.filter((r) => r.session === s).sort((a, b) => a.n - b.n));
    return sessions.sort((a, b) => a[0].at - b[0].at);
  }
}
