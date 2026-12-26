import type { ClassId } from '../data/classes';
import { MemoryStorage, ROSTER_KEY, Roster, charKey, type CharacterActions, type CreateResult, type RenameResult } from '../systems/roster';
import { ApiError, type Api } from './api';

interface Row { id: string; state: object; rev: number; saved_at: string }
interface Profile { login_id: string; role: 'player' | 'admin'; suspended: boolean }
/** lost는 더 저장할 수 없게 된 까닭 */
export type LostReason = 'taken_over' | 'signed_out' | 'suspended' | 'missing' | 'rejected';

const LAST_KEY = 'chosun-online-last';
/** 사냥하는 동안 이 간격마다 서버에 저장한다(ms). 나갈 때와 창을 닫을 때는 곧바로 저장한다 */
const SAVE_EVERY = 10_000;
const RETRY = 5_000;

/** 캐릭터 목록은 기기에 저장할 때와 같은 Roster가 맡고, 그 기록만 서버와 맞춘다. */
class SyncedStorage extends MemoryStorage {
  onWrite: (key: string, text: string) => void = () => undefined;
  setItem(key: string, text: string): void {
    super.setItem(key, text);
    this.onWrite(key, text);
  }
}

/** 로그인한 계정의 캐릭터. 서버의 기록이 늘 먼저이며, 기기에는 캐릭터를 남기지 않는다. */
export class OnlineGame implements CharacterActions {
  readonly roster: Roster;
  private readonly storage = new SyncedStorage();
  private playing: { id: string; session: string; rev: number } | null = null;
  private pending: string | null = null;
  private sending: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSent = 0;
  private dead = false;
  /** 저장이 밀리면 false, 다시 이어지면 true로 알린다 */
  onConnection: (ok: boolean) => void = () => undefined;
  onLost: (reason: LostReason) => void = () => undefined;

  constructor(
    private readonly api: Api,
    readonly profile: Profile,
    private readonly local: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly now: () => number = Date.now,
  ) {
    this.roster = new Roster(this.storage);
    this.roster.remote = true;
    this.roster.flush = () => this.flush();
    this.roster.hurry = () => void this.push(true);
    this.storage.onWrite = (key, text) => {
      if (key === ROSTER_KEY) this.keepLast();
      if (!this.playing || key !== charKey(this.playing.id)) return;
      this.pending = text;
      this.schedule(Math.max(0, this.lastSent + SAVE_EVERY - this.now()));
    };
  }

  /** 로그인한 사람을 확인하고 캐릭터를 불러온다. 초대를 받지 않은 계정이면 not_member */
  static async start(api: Api, local: Pick<Storage, 'getItem' | 'setItem'> | null, now?: () => number): Promise<OnlineGame> {
    const [profile] = await api.select<Profile>('profiles?select=login_id,role,suspended');
    if (!profile) throw new ApiError('not_member');
    if (profile.suspended) throw new ApiError('suspended');
    const game = new OnlineGame(api, profile, local, now);
    await game.load();
    return game;
  }

  private keepLast(): void {
    try {
      if (this.roster.last) this.local?.setItem(LAST_KEY, this.roster.last);
    } catch {
      // 다음에 첫 번째 캐릭터가 골라져 있을 뿐이다.
    }
  }

  private put({ id, state, saved_at }: Row): void {
    this.storage.setItem(charKey(id), JSON.stringify({ ...state, id, savedAt: Date.parse(saved_at) }));
  }

  private async load(pick?: string): Promise<void> {
    const rows = await this.api.select<Row>('characters?select=id,state,rev,saved_at&order=created_at');
    let last = pick ?? this.roster.last;
    try {
      last ??= this.local?.getItem(LAST_KEY) ?? null;
    } catch {
      // 고르지 않은 채 시작한다.
    }
    this.storage.data.clear();
    for (const row of rows) this.put(row);
    this.storage.setItem(ROSTER_KEY, JSON.stringify({ version: 1, order: rows.map((r) => r.id), last, importedAt: null }));
  }

  async create(name: string, classId: ClassId): Promise<CreateResult> {
    try {
      const id = await this.api.rpc<string>('create_character', { new_name: name.trim(), new_class: classId });
      await this.load(id);
      return { ok: true, id };
    } catch (e) {
      const code = (e as ApiError).code;
      return { ok: false, reason: code === 'name' || code === 'duplicate' || code === 'full' || code === 'class' ? code : 'server' };
    }
  }

  async rename(id: string, name: string): Promise<RenameResult> {
    try {
      await this.api.rpc('rename_character', { character_id: id, new_name: name.trim() });
      await this.load();
      return 'ok';
    } catch (e) {
      const code = (e as ApiError).code;
      return code === 'name' || code === 'duplicate' ? code : 'server';
    }
  }

  async remove(id: string): Promise<boolean> {
    try {
      await this.api.rpc('delete_character', { character_id: id });
      await this.load();
      return true;
    } catch {
      return false;
    }
  }

  /** 플레이를 시작한다. 다른 기기에서 같은 캐릭터로 하고 있었으면 그쪽은 끝난다. 실패하면 까닭을 던진다. */
  async open(id: string): Promise<void> {
    this.stop();
    const { session, rev, state, saved_at } = await this.api.rpc<{ session: string; rev: number; state: object; saved_at: string }>('enter_character', { character_id: id });
    this.put({ id, state, rev, saved_at });
    this.playing = { id, session, rev };
    this.lastSent = this.now();
  }

  private stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.playing = null;
    this.pending = null;
  }

  private schedule(delay: number): void {
    if (this.timer || this.sending || this.dead) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.push();
    }, delay);
  }

  /** 밀린 기록 가운데 마지막 것 하나만 보낸다. */
  private push(keepalive = false): Promise<void> {
    const { playing, pending } = this;
    if (!playing || pending === null || this.dead) return Promise.resolve();
    this.pending = null;
    this.lastSent = this.now();
    // 답을 받지 못했어도 번호는 다시 쓰지 않는다. 서버는 더 큰 번호만 받는다.
    playing.rev++;
    const { id: _id, savedAt: _at, ...state } = JSON.parse(pending) as Record<string, unknown>;
    const sent = this.api.rpc('save_character', { character_id: playing.id, play_session: playing.session, new_rev: playing.rev, new_state: state }, keepalive).then(
      () => this.onConnection(true),
      (e: unknown) => {
        if (this.playing !== playing) return;
        const code = e instanceof ApiError ? e.code : 'server';
        if (code === 'network') {
          this.pending ??= pending;
          this.onConnection(false);
          return;
        }
        // 창을 닫으며 보낸 것이 먼저 닿으면 앞의 것은 버려진다. 잃는 것은 없다.
        if (code === 'stale') return;
        this.dead = true;
        this.onLost(code === 'taken_over' || code === 'signed_out' || code === 'suspended' || code === 'missing' ? code : 'rejected');
      },
    ).finally(() => {
      if (this.sending === sent) this.sending = null;
      if (this.pending !== null) this.schedule(RETRY);
    });
    return (this.sending = sent);
  }

  /** 지금까지의 기록이 모두 서버에 남았으면 true */
  private async flush(): Promise<boolean> {
    await this.sending;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.push();
    return this.pending === null && !this.dead;
  }

  async signOut(): Promise<void> {
    await this.flush();
    await this.api.signOut();
  }
}
