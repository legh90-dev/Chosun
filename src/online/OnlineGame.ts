import type { ClassId } from '../data/classes';
import { MemoryStorage, ROSTER_KEY, Roster, charKey, type CharacterActions, type CreateResult, type RenameResult } from '../systems/roster';
import type { World } from '../systems/World';
import { ApiError, type Api } from './api';
import { MAX_BATCHES, MAX_EVENTS, RULES } from './growth';
import type { ArtAsk } from '../systems/artsAdmin';
import { Outbox, type Report, type ReportStore } from './Outbox';
import type { BoardApi, BoxItem, Post, PostList } from '../data/board';
import { ITEMS } from '../data/items';
import type { TownServices } from '../systems/localTown';
import { PlayLink, type Connection, type Entered, type LostReason, type MarketAsk, type StorageAnswer } from './PlayLink';
import type { StorageMove } from './storage';

interface Row { id: string; state: object; rev: number; saved_at: string }
/** 랭킹의 한 줄. 서버는 이 넷과 내 것인지만 알려 준다 */
export interface RankRow { rank: number; name: string; classId: ClassId; level: number; mine: boolean }
/** hidden은 내 캐릭터가 랭킹에서 빠지는 계정(관리자)인지 */
export interface Ranking { total: number; rows: RankRow[]; mine: RankRow[]; hidden?: boolean }
interface Profile { login_id: string; role: 'player' | 'admin'; suspended: boolean }
/** 되살리다 끊기면 다시 해 보는 횟수와 처음 간격(ms). 그래도 안 되면 들어가지 않고 기록을 남겨 둔다 */
const RESCUE = { tries: 4, first: 1000 };
/** 지난번에 보내지 못한 것 가운데 되살린 처치와, 서버가 받지 않은 처치의 수 */
export interface Rescued { kills: number; lost: number; why: string }
const killsIn = (reports: readonly Report[]): number => reports.reduce((n, r) => n + r.events.filter(([k]) => k === 'kill').length, 0);
/** 서버가 그 기록을 처리하다 실패하기를 이만큼(들어가려 한 횟수) 되풀이하면, 영영 들어가지 못하지 않게 접어 둔다 */
const MAX_BROKEN = 5;
const LAST_KEY = 'chosun-online-last';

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
  private offset = 0;
  private playing: { id: string; entered: Entered } | null = null;
  private link: PlayLink | null = null;
  private readonly outbox: Outbox;
  /** 보내지 못한 기록을 이 기기에 남겨 둘 수 있는지 */
  get keeps(): boolean {
    return this.outbox.working;
  }

  /** 이번에 들어오며 되살린 것. 없으면 null */
  rescued: Rescued | null = null;
  onConnection: (state: Connection, limited?: boolean) => void = () => undefined;
  onLost: (reason: LostReason) => void = () => undefined;
  onRefused: () => void = () => undefined;

  constructor(
    private readonly api: Api,
    readonly profile: Profile,
    private readonly local: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly now: () => number = Date.now,
    reports: ReportStore | null = null,
  ) {
    this.outbox = new Outbox(reports, profile.login_id, now);
    this.roster = new Roster(this.storage);
    this.roster.remote = true;
    this.roster.flush = async () => this.link?.flush() ?? true;
    this.roster.hurry = () => this.link?.hurry();
    this.storage.onWrite = (key, text) => {
      if (key === ROSTER_KEY) this.keepLast();
      // 성장은 한 일로만 보내므로 여기서는 설정만 살핀다.
      if (this.playing && key === charKey(this.playing.id)) this.link?.keepSettings(JSON.parse(text) as Record<string, unknown>);
    };
  }

  /** 로그인한 사람을 확인하고 캐릭터를 불러온다. 가입을 끝맺지 못한 계정이면 not_member */
  static async start(api: Api, local: Pick<Storage, 'getItem' | 'setItem'> | null, now?: () => number, reports: ReportStore | null = null): Promise<OnlineGame> {
    const [profile] = await api.select<Profile>('profiles?select=login_id,role,suspended');
    if (!profile) throw new ApiError('not_member');
    if (profile.suspended) throw new ApiError('suspended');
    const game = new OnlineGame(api, profile, local, now, reports);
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

  /** from위부터 쉰 명과, 내 캐릭터 모두의 순위. 너무 잦으면 slow */
  ranking(from: number): Promise<Ranking> {
    return this.api.rpc<Ranking>('ranking', { from_rank: from });
  }

  /** 계정 공유 창고를 보거나 옮긴다. 플레이하는 동안에만 쓴다 */
  accountStorage(moves: readonly StorageMove[]): Promise<StorageAnswer> {
    return this.link ? this.link.storage(moves) : Promise.reject(new ApiError('signed_out'));
  }

  /** 한 직업만의 랭킹. 규칙과 답의 모양은 ranking과 같다 */
  classRanking(from: number, classId: ClassId): Promise<Ranking> {
    return this.api.rpc<Ranking>('ranking_by', { from_rank: from, only_class: classId });
  }

  /** 마을의 대장간, 보따리상, 게시판. 모두 서버가 정한다. 플레이하는 동안에만 쓴다 */
  get town(): TownServices {
    const { api } = this;
    const linked = <T>(act: (link: PlayLink) => Promise<T>): Promise<T> => (this.link ? act(this.link) : Promise.reject(new ApiError('signed_out')));
    const market = async (ask: MarketAsk): Promise<number> => {
      const { result, post } = await linked((l) => l.market(ask));
      if (result !== 'ok') throw Object.assign(new Error(result), { code: result });
      return post!;
    };
    const board: BoardApi = {
      list: ({ board, page, search, onlyOpen }) => {
        const word = search.trim();
        // 아이템의 이름은 DB에 없으므로 이름이 맞는 것의 이름표를 함께 보낸다.
        const items = board === 'trade' && word ? [...ITEMS.values()].filter((i) => i.name.includes(word)).map((i) => i.id) : [];
        return api.rpc<PostList>('board_list', { board_name: board, page, search: word, items, only_open: onlyOpen });
      },
      read: (id) => api.rpc<Post>('board_read', { post_id: id }),
      write: async ({ board, title, body, pinned, offer }, request) => {
        if (offer) return market({ action: 'sell', request, uid: offer.uid, item: offer.itemId, level: offer.enhancementLevel, count: offer.count, price: offer.price, title, text: body });
        return api.rpc<number>('board_write', { board_name: board, character_id: this.playing?.id, title, body, request, pinned });
      },
      edit: (id, { title, body, pinned, offer }) => api.rpc('board_edit', { post_id: id, title, body, pinned, price: offer?.price ?? null }),
      remove: (id) => api.rpc('board_delete', { post_id: id }),
      finish: (id, result) => api.rpc('board_finish', { post_id: id, result }),
      buy: async (id, price) => void (await market({ action: 'buy', post: id, price })),
      box: () => api.rpc<BoxItem[]>('market_box', {}),
      collect: async (id) => void (await market({ action: 'collect', post: id })),
    };
    return { local: false, forge: (uid, level) => linked((l) => l.forge(uid, level)), pedlar: (buy) => linked((l) => l.pedlar(buy)), ride: (to, price, by) => linked((l) => l.ride(to, price, by)), board,
      // 메뉴를 보일지만 정한다. 권한은 서버가 지급할 때마다 다시 본다.
      ...(this.profile.role === 'admin' ? { grant: (itemId: string, count: number) => linked((l) => l.grant(itemId, count)), arts: (ask: ArtAsk) => linked((l) => l.arts(ask)) } : {}) };
  }

  /** 플레이를 시작한다. 다른 기기에서 같은 캐릭터로 하고 있었으면 그쪽은 끝난다. 실패하면 까닭을 던진다. */
  async open(id: string): Promise<void> {
    this.link?.stop();
    this.link = this.playing = null;
    // 새로 들어가면 앞의 접속은 끝나 그 기록을 받아 주지 않는다. 반드시 먼저 보낸다.
    await this.rescue(id);
    const entered = await this.api.play<Entered>({ op: 'enter', v: RULES, character: id });
    this.put({ id, state: entered.state, rev: 0, saved_at: new Date(entered.now).toISOString() });
    this.playing = { id, entered };
    this.offset = entered.now - this.now();
  }

  /** 지난번에 갑자기 끝나 보내지 못한 기록을 그때의 접속 번호로 보낸다. 서버는 이미 처리한 번호를 건너뛴다. */
  private async rescue(id: string): Promise<void> {
    this.rescued = null;
    const done: Rescued = { kills: 0, lost: 0, why: '' };
    for (const session of await this.outbox.pending(id)) {
      for (let left = session; left.length > 0;) {
        let [n, events] = [0, 0];
        while (n < left.length && n < MAX_BATCHES && (n === 0 || events + left[n].events.length <= MAX_EVENTS)) events += left[n++].events.length;
        const part = left.slice(0, n).map((r) => ({ ...r, tries: r.tries + 1 }));
        this.outbox.update(part.map((r) => ({ ...r, status: 'sent' })));
        let why = '';
        try {
          const { seq, refused } = await this.askRescue(id, part);
          if (seq < part[n - 1].n) why = 'order';
          // 서버는 받지 않은 일만 빼고 나머지는 처리했다.
          else if (refused) {
            this.outbox.refuse(part, 'refused');
            done.why = 'refused';
          }
          else this.outbox.drop(part.map((r) => r.id));
        } catch (e) {
          const code = e instanceof ApiError ? e.code : 'server';
          const broken = (left[0].broken ?? 0) + 1;
          const stuck = e instanceof ApiError && e.broken && broken >= MAX_BROKEN;
          if (e instanceof ApiError && e.broken) this.outbox.update([{ ...part[0], status: 'sent', broken }]);
          // 다시 해 볼 수 있는 까닭이면 기록을 그대로 두고 들어가지 않는다.
          if (!stuck && (code === 'network' || code === 'slow' || code === 'busy' || code === 'signed_out' || code === 'suspended' || code === 'not_member' || code === 'update')) throw e;
          why = stuck ? 'broken' : code;
        }
        if (why) {
          // 앞의 것이 빠지면 뒤의 것도 받아 주지 않는다.
          this.outbox.refuse(left, why);
          done.lost += killsIn(left);
          done.why = why;
          break;
        }
        done.kills += killsIn(part);
        left = left.slice(n);
      }
    }
    if (done.kills || done.lost) this.rescued = done;
  }

  private async askRescue(id: string, part: readonly Report[]): Promise<{ seq: number; refused?: boolean }> {
    // more: 화면이 없어 견줄 셈이 없다는 뜻으로 쓴다. 서버가 무엇을 더 주지는 않는다.
    const body = { op: 'report', v: RULES, character: id, session: part[0].session, known: part[0].n - 1, batches: part.map(({ n, events }) => ({ n, events })), more: true, mark: 0, settings: null };
    for (let i = 0; ; i++) {
      try {
        return await this.api.play(body);
      } catch (e) {
        const code = e instanceof ApiError ? e.code : 'server';
        // 한도는 몇 초 만에 풀리지 않는다. 막힌 서버를 거듭 부르지 않는다.
        if (i + 1 >= RESCUE.tries || (e as ApiError).limited || (code !== 'network' && code !== 'slow' && code !== 'busy')) throw e;
        await new Promise((done) => setTimeout(done, RESCUE.first * 2 ** i));
      }
    }
  }

  /** 연결이 돌아왔거나 화면으로 돌아왔을 때 */
  wake(): void {
    this.link?.wake();
  }

  /** 기록을 읽은 게임 세계를 서버와 잇는다. 이때부터 성장은 서버가 정한다. */
  attach(world: World): void {
    const { id, entered } = this.playing!;
    const link = new PlayLink(world, id, entered, (body, keepalive) => this.api.play(body, keepalive), this.now, this.outbox);
    link.onConnection = (state, limited) => this.onConnection(state, limited);
    link.onLost = (reason) => this.onLost(reason);
    link.onRefused = () => this.onRefused();
    this.link = link;
  }

  /** 서버의 시각(ms) */
  serverNow = (): number => this.now() + (this.link?.offset ?? this.offset);

  /** 연결이 너무 오래 끊겨 사냥을 멈춰야 하는지 */
  get paused(): boolean {
    return this.link?.paused ?? false;
  }

  async signOut(): Promise<void> {
    await this.link?.flush();
    await this.api.signOut();
  }
}
