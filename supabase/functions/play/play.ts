import type { ClassId } from '../../../src/data/classes';
import { currentEvent } from '../../../src/data/events';
import { zoneDef } from '../../../src/data/zones';
import { Ledger, SeededTickets, carryOver, cleanGrowth, newPlay, outdated, shopOf, withSettings, type PlayState } from '../../../src/online/growth';
import { applyMoves, readMoves, storageChange, type StoredItem } from '../../../src/online/storage';
import type { Raw } from '../../../src/systems/save';

/**
 * 들어가기와 보고를 처리하는 규칙. DB에 묻는 일은 deps로 받으므로 Deno 밖에서도 시험할 수 있다.
 * 기기가 보낸 것 가운데 결과(레벨, 골드, 수량)로 쓰는 것은 하나도 없다. 무엇을 했는지만 읽는다.
 */
export interface PlayDeps {
  /** 서버 전용 DB 함수. 실패하면 code에 우리 함수가 알린 낱말이 담긴 오류를 던진다 */
  rpc<T>(name: string, args: Record<string, unknown>): Promise<T>;
  rand(): number;
}
interface Loaded { error?: string; rev: number; state: Raw; seq: number; play: PlayState; last: number; now: number }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** 한 번에 받는 일의 수. 연결이 끊겼다 이어져도 이보다 적다 */
const MAX_EVENTS = 4000;
export const MAX_BODY = 200_000;
const RETRIES = 3;

const seed = (rand: () => number): string => Array.from({ length: 6 }, () => Math.floor(rand() * 2 ** 32).toString(36)).join('');

function open(state: Raw, play: PlayState, now: number, before: number, rand: () => number) {
  let ledger: Ledger;
  const tickets = new SeededTickets(play, state.classId as ClassId, () => zoneDef(ledger.zone), rand);
  const rate = currentEvent(now)?.rate ?? 1;
  ledger = new Ledger(state, play, { now, before, rate, tickets, rand, strict: true });
  return { ledger, tickets, rate };
}
const sums = (s: Raw) => ({ level: s.level, exp: s.exp, gold: s.gold });

export async function play(who: string, input: unknown, deps: PlayDeps): Promise<object> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.character !== 'string' || !UUID.test(body.character)) return { error: 'form' };
  if (body.op === 'enter') return enter(who, body.character, body.v, deps);
  if (body.op === 'report') return report(who, body.character, body, deps);
  if (body.op === 'storage') return storage(who, body.character, body, deps);
  return { error: 'form' };
}

async function enter(who: string, character: string, version: unknown, { rpc, rand }: PlayDeps): Promise<object> {
  const got = await rpc<{ error?: string; session: string; rev: number; state: Raw; play: PlayState | null; now: number }>('play_enter', { who, character_id: character });
  if (got.error) return { error: got.error };
  // 옛 화면은 새 무공과 비법서를 모른다. 새로 고치게 한다.
  if (outdated(got.state.classId as ClassId, version)) return { error: 'update' };
  const old = got.play;
  const mem = newPlay(old?.seed ?? seed(rand));
  // 나갔다 들어와도 이미 본 표가 바뀌지 않게 이어서 쓴다.
  if (old) carryOver(old, mem);
  const { ledger, tickets, rate } = open(cleanGrowth(got.state), mem, got.now, got.now, rand);
  const before = sums(got.state);
  // 지난번에 잡고 줍기 전에 끊긴 것이 있으면 챙겨 준다.
  mem.ground = old?.ground ?? [];
  for (const [no, loot] of [...mem.ground]) loot.forEach((l, i) => l && ledger.pick(no, i));
  mem.ground = [];
  ledger.shop.refresh();
  const state = ledger.result();
  const saved = await rpc<string>('play_commit', { who, character_id: character, play_session: got.session, base_rev: got.rev, base_seq: 0, new_seq: 0, at_ms: got.now, new_state: state, new_play: mem, log: { before, after: sums(state), changes: ledger.changes }, rejects: null });
  if (saved !== 'ok') return { error: saved === 'conflict' ? 'busy' : saved };
  return { session: got.session, now: got.now, rate, state, tickets: tickets.open() };
}

interface Batch { n: number; events: unknown[] }
function readBatches(v: unknown): Batch[] | null {
  if (!Array.isArray(v) || v.length > 50) return null;
  let total = 0;
  for (const b of v as Partial<Batch>[]) {
    if (!b || !Number.isSafeInteger(b.n) || b.n! < 1 || !Array.isArray(b.events)) return null;
    total += b.events.length;
  }
  return total <= MAX_EVENTS ? (v as Batch[]) : null;
}

async function report(who: string, character: string, body: Record<string, unknown>, { rpc, rand }: PlayDeps): Promise<object> {
  const batches = readBatches(body.batches);
  if (!batches || typeof body.session !== 'string' || !UUID.test(body.session)) {
    await rpc('play_reject', { who, character_id: character, why: 'form', detail: JSON.stringify(body).slice(0, 300) });
    return { error: 'form' };
  }
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded>('play_load', { who, character_id: character, play_session: body.session });
    if (got.error) return { error: got.error };
    // 이미 처리한 번호는 건너뛴다. 답을 잃어 다시 보낸 것이다.
    const fresh = batches.filter((b) => b.n > got.seq);
    if (fresh.some((b, k) => b.n !== got.seq + 1 + k)) return { error: 'order' };
    const { ledger, tickets, rate } = open(withSettings(got.state, body.settings), got.play, got.now, got.last, rand);
    const before = sums(got.state);
    const edge = tickets.edge;
    const rejects: [string, string][] = [];
    for (const { events } of fresh) for (const e of events) {
      const why = ledger.apply(e);
      if (why) rejects.push([why, JSON.stringify(e) ?? '']);
    }
    const refused = rejects.length > 0;
    // 기기가 앞의 답을 모두 받았고, 셈한 결과도 같으면 짧게 답한다. 아니면 서버의 기록 전체로 맞추게 한다.
    const agrees = body.mark === ledger.mark;
    if (!refused && !agrees && fresh.length > 0) rejects.push(['differs', `${String(body.mark)} ${ledger.mark}`]);
    // 상품은 셈을 견준 뒤에 바꾼다. 기기는 아직 모르기 때문이다.
    const restocked = fresh.length > 0 && ledger.shop.refresh();
    const same = !refused && agrees && body.known === got.seq;
    const state = ledger.result();
    const seq = got.seq + fresh.length;
    if (fresh.length > 0) {
      const saved = await rpc<string>('play_commit', { who, character_id: character, play_session: body.session, base_rev: got.rev, base_seq: got.seq, new_seq: seq, at_ms: got.now, new_state: state, new_play: ledger.play, log: { before, after: sums(state), changes: ledger.changes }, rejects });
      if (saved === 'conflict') continue;
      if (saved !== 'ok') return { error: saved };
    }
    // 옛 화면에서 한 일도 여기까지는 저장한다.
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const common = { seq, now: got.now, rate, late: ledger.late, ...(restocked ? { shop: shopOf(ledger.shop) } : {}) };
    if (same) return { ...common, tickets: tickets.open(edge) };
    return { ...common, full: { state, tickets: tickets.open(), ground: ledger.play.ground, boss: ledger.play.boss.active, no: ledger.play.no }, refused };
  }
  return { error: 'busy' };
}

/**
 * 계정 공유 창고를 보거나(moves가 빔) 가방과 창고 사이를 옮긴다. 여러 가지를 함께 옮기면 모두 되거나 모두 안 된다.
 * 같은 요청 번호를 다시 보내면 옮기지 않고 지금 상태만 알려 준다. 답을 잃은 기기는 같은 번호로 다시 묻는다.
 */
async function storage(who: string, character: string, body: Record<string, unknown>, { rpc, rand }: PlayDeps): Promise<object> {
  const moves = readMoves(body.moves);
  const { session, request } = body;
  if (!moves || typeof session !== 'string' || !UUID.test(session) || typeof request !== 'string' || !UUID.test(request)) {
    await rpc('play_reject', { who, character_id: character, why: 'form', detail: JSON.stringify(body).slice(0, 300) });
    return { error: 'form' };
  }
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded & { storage_rev: number; storage: StoredItem[]; done: boolean }>('storage_load', { who, character_id: character, play_session: session, request });
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const { ledger, tickets, rate } = open(got.state, got.play, got.now, got.last, rand);
    const answer = (result: string, state: Raw, items: StoredItem[]) => ({
      seq: got.seq, now: got.now, rate, late: [], refused: false, result, storage: items,
      full: { state, tickets: tickets.open(), ground: ledger.play.ground, boss: ledger.play.boss.active, no: ledger.play.no },
    });
    if (moves.length === 0) return { result: 'ok', storage: got.storage };
    if (got.done) return answer('ok', got.state, got.storage);
    const moved = applyMoves(ledger.player.inventory, got.storage, moves, got.now, () => crypto.randomUUID());
    if (moved.result !== 'ok') return answer(moved.result, got.state, got.storage);
    const state = ledger.result();
    const change = { ...storageChange(got.storage, moved.stored), moves: moved.log };
    const saved = await rpc<string>('storage_commit', { who, character_id: character, play_session: session, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: ledger.play, storage_rev: got.storage_rev, request, change });
    if (saved === 'conflict') continue;
    if (saved !== 'ok') return { error: saved };
    const outs = new Set(moved.log.flatMap((l) => (l.kind === 'out' ? [l.itemId] : [])));
    return answer('ok', state, moved.stored.map((s) => (outs.has(s.itemId) ? { ...s, outAt: got.now } : s)));
  }
  return { error: 'busy' };
}
