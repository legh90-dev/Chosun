import type { ClassId } from '../../../src/data/classes';
import { currentEvent } from '../../../src/data/events';
import { FARE_REV } from '../../../src/data/fares';
import { zoneDef, type ZoneId } from '../../../src/data/zones';
import { Ledger, MAX_BATCHES, MAX_EVENTS, SeededTickets, carryOver, cleanGrowth, newPlay, outdated, shopOf, withSettings, type PlayState, type RideLog } from '../../../src/online/growth';
import { applyMoves, readMoves, storageChange, type StoredItem } from '../../../src/online/storage';
import { checkPedlar, pedlarPeriod, rollRestock, type PedlarGood, type PedlarResult, type PedlarView } from '../../../src/data/pedlar';
import { itemDef } from '../../../src/data/items';
import { grantItem, levelFree, type AdminGrantResult } from '../../../src/systems/adminShop';
import { changeArt, readArtAsk, withArts, type ArtAsk, type ArtLog, type ArtResult } from '../../../src/systems/artsAdmin';
import { forge, type ForgeResult, type ForgeTry } from '../../../src/systems/forge';
import { buySale, collectSale, consign, type MarketResult, type Sale } from '../../../src/systems/market';
import { isRideWay, type RideResult } from '../../../src/systems/ride';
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
export const MAX_BODY = 200_000;
const RETRIES = 3;

const seed = (rand: () => number): string => Array.from({ length: 6 }, () => Math.floor(rand() * 2 ** 32).toString(36)).join('');

function open(state: Raw, play: PlayState, now: number, before: number, rand: () => number, waive = false) {
  let ledger: Ledger;
  const tickets = new SeededTickets(play, state.classId as ClassId, () => zoneDef(ledger.zone), rand);
  const rate = currentEvent(now)?.rate ?? 1;
  ledger = new Ledger(state, play, { now, before, rate, tickets, rand, strict: true, waive });
  return { ledger, tickets, rate };
}
const sums = (s: Raw) => ({ level: s.level, exp: s.exp, gold: s.gold });

export async function play(who: string, input: unknown, deps: PlayDeps): Promise<object> {
  const body = (input ?? {}) as Record<string, unknown>;
  if (typeof body.character !== 'string' || !UUID.test(body.character)) return { error: 'form' };
  if (body.op === 'enter') return enter(who, body.character, body.v, deps);
  if (body.op === 'report') return report(who, body.character, body, deps);
  if (body.op === 'storage') return storage(who, body.character, body, deps);
  if (body.op === 'forge') return smith(who, body.character, body, deps);
  if (body.op === 'pedlar') return pedlar(who, body.character, body, deps);
  if (body.op === 'market') return market(who, body.character, body, deps);
  if (body.op === 'travel') return travel(who, body.character, body, deps);
  if (body.op === 'grant') return grant(who, body.character, body, deps);
  if (body.op === 'arts') return arts(who, body.character, body, deps);
  return { error: 'form' };
}

async function enter(who: string, character: string, version: unknown, { rpc, rand }: PlayDeps): Promise<object> {
  const got = await rpc<{ error?: string; session: string; rev: number; state: Raw; play: PlayState | null; now: number }>('play_enter', { who, character_id: character });
  if (got.error) return { error: got.error };
  // 옛 화면은 새 무공과 비법서를 모른다. 새로 고치게 한다.
  if (outdated(got.state.classId as ClassId, version)) return { error: 'update' };
  const old = got.play;
  const mem = newPlay(old?.seed ?? seed(rand));
  // 나갔다 들어와도 이미 본 표가 바뀌지 않고, 남은 사냥 시간도 새로 받지 않게 이어서 쓴다.
  if (old) carryOver(old, mem, got.now);
  const { ledger, tickets, rate } = open(cleanGrowth(got.state), mem, got.now, got.now, rand);
  const before = sums(got.state);
  // 지난번에 잡고 줍기 전에 끊긴 것이 있으면 챙겨 준다.
  mem.ground = old?.ground ?? [];
  for (const [no, loot] of [...mem.ground]) loot.forEach((l, i) => l && ledger.pick(no, i));
  mem.ground = [];
  ledger.shop.refresh();
  const state = ledger.result();
  const saved = await rpc<string>('play_commit', { who, character_id: character, play_session: got.session, base_rev: got.rev, base_seq: 0, new_seq: 0, at_ms: got.now, new_state: state, new_play: mem, log: { before, after: sums(state), changes: withRides(ledger.changes, old?.rides) }, rejects: null });
  if (saved !== 'ok') return { error: saved === 'conflict' ? 'busy' : saved };
  return { session: got.session, now: got.now, rate, state, tickets: tickets.open() };
}

interface Batch { n: number; events: unknown[] }
function readBatches(v: unknown): Batch[] | null {
  if (!Array.isArray(v) || v.length > MAX_BATCHES) return null;
  let total = 0;
  for (const b of v as Partial<Batch>[]) {
    if (!b || !Number.isSafeInteger(b.n) || b.n! < 1 || !Array.isArray(b.events)) return null;
    total += b.events.length;
  }
  return total <= MAX_EVENTS ? (v as Batch[]) : null;
}

/**
 * 레벨이 모자란 지급품을 차려는 보고면 관리자인지 DB에 묻는다. 그런 물건이 없으면 묻지 않는다.
 * grant_load는 읽기만 하며, 관리자가 아니면 denied를 돌려준다.
 */
async function mayWaive(who: string, character: string, session: string, state: Raw, batches: Batch[], rpc: PlayDeps['rpc']): Promise<boolean> {
  const bag = Array.isArray(state.inventory) ? (state.inventory as { itemId: string; granted?: boolean }[]) : [];
  const worn = Object.values((state.equipped ?? {}) as Record<string, { itemId: string; granted?: boolean } | null>);
  if (![...bag, ...worn].some((i) => i && levelFree(i) && Number(state.level) < itemDef(i.itemId).level) || !batches.some((b) => b.events.some((e) => Array.isArray(e) && e[0] === 'use'))) return false;
  const got = await rpc<{ denied?: boolean; error?: string }>('grant_load', { who, character_id: character, play_session: session, request: crypto.randomUUID() });
  return !got.denied && !got.error;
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
    const waive = await mayWaive(who, character, body.session, got.state, fresh, rpc);
    const { ledger, tickets, rate } = open(withSettings(got.state, body.settings), got.play, got.now, got.last, rand, waive);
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
    // 밀린 것을 나누어 보내는 중(more)이면 기기의 셈은 아직 뒤의 것까지 든 값이라 견주지 않는다. 마지막 요청에서 견준다.
    const more = body.more === true;
    if (!refused && !agrees && !more && fresh.length > 0) rejects.push(['differs', `${String(body.mark)} ${ledger.mark}`]);
    // 상품은 셈을 견준 뒤에 바꾼다. 기기는 아직 모르기 때문이다.
    const restocked = fresh.length > 0 && !more && ledger.shop.refresh();
    const same = !refused && (agrees || more) && body.known === got.seq;
    const state = ledger.result();
    const seq = got.seq + fresh.length;
    if (fresh.length > 0) {
      const { rides } = ledger.play;
      delete ledger.play.rides;
      const saved = await rpc<string>('play_commit', { who, character_id: character, play_session: body.session, base_rev: got.rev, base_seq: got.seq, new_seq: seq, at_ms: got.now, new_state: state, new_play: ledger.play, log: { before, after: sums(state), changes: withRides(ledger.changes, rides) }, rejects });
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

/** 강화와 구매, 지급의 요청이 갖춘 것인지. 아니면 적어 두고 null */
async function readTrade(who: string, character: string, body: Record<string, unknown>, numbers: readonly unknown[], { rpc }: PlayDeps): Promise<{ session: string; request: string } | null> {
  const { session, request } = body;
  if (typeof session === 'string' && UUID.test(session) && typeof request === 'string' && UUID.test(request) && numbers.every((n) => Number.isSafeInteger(n))) return { session, request };
  await rpc('play_reject', { who, character_id: character, why: 'form', detail: JSON.stringify(body).slice(0, 300) });
  return null;
}
/** 창고처럼, 처리한 뒤의 기록 전체를 돌려주어 기기가 맞추게 한다 */
const settled = (got: Loaded, { ledger, tickets, rate }: ReturnType<typeof open>, state: Raw) => ({
  seq: got.seq, now: got.now, rate, late: [], refused: false,
  full: { state, tickets: tickets.open(), ground: ledger.play.ground, boss: ledger.play.boss.active, no: ledger.play.no },
});

/**
 * 장비를 한 번 강화한다. 성공했는지는 여기서 뽑은 수로만 정하고, 기기는 어느 장비를 몇 단계로 보고 있는지만 보낸다.
 * 단계의 한도(+7)와 부서지는 단계는 저장된 장비를 보고 정하므로 기기가 무엇을 보내든 넘을 수 없다.
 * 같은 요청 번호를 다시 보내면 다시 두드리지 않고 처음의 결과를 알려 준다.
 */
async function smith(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const { uid, level } = body;
  const ids = await readTrade(who, character, body, [uid, level], deps);
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded & { done: Pick<ForgeTry, 'to' | 'success' | 'broken'> | null }>('forge_load', { ...key, request: ids.request });
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const opened = open(got.state, got.play, got.now, got.last, rand);
    const answer = (result: ForgeResult, state: Raw, done: Pick<ForgeTry, 'to' | 'success' | 'broken'> | null) => ({ ...settled(got, opened, state), result, success: done?.success ?? false, broken: done?.broken ?? false, level: done?.to ?? level });
    if (got.done) return answer('ok', got.state, got.done);
    const { result, done } = forge(opened.ledger.player, uid as number, level as number, rand);
    if (!done) return answer(result, got.state, null);
    const state = opened.ledger.result();
    const saved = await rpc<string>('forge_commit', { ...key, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: opened.ledger.play, request: ids.request, attempt: done });
    if (saved === 'conflict') continue;
    if (saved !== 'ok') return { error: saved };
    return answer('ok', state, done);
  }
  return { error: 'busy' };
}

/**
 * 지도에서 고른 사냥터로 삯을 받고 바로 보낸다. 지금 있는 곳과 골드, 삯은 모두 저장된 기록과 규칙으로 셈하고 기기가 본 삯과 다르면 보내지 않는다.
 * 골드와 있는 곳은 한 번에 저장되므로 삯만 나가거나 몸만 가는 일이 없다. 같은 요청 번호를 다시 보내면 처음의 결과만 알려 준다.
 * 번호와 이동의 기록은 접속 기억(play)에 적어 두어 DB의 표와 함수를 바꾸지 않는다.
 * 기록표(play_log)는 보고 번호마다 한 줄만 받으므로 이동은 다음 보고의 줄에 함께 적는다.
 */
const withRides = (changes: object, rides?: RideLog[]): object => (rides?.length ? { ...changes, rides } : changes);
/** 보고 없이 이동만 되풀이해도 접속 기억이 끝없이 커지지 않게 한다 */
const MOST_RIDES = 50;
/** 이미 처리한 것으로 기억하는 이동 요청의 수 */
const PAST_RIDES = 10;
async function travel(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const { to, price, by } = body;
  const ids = typeof to === 'string' ? await readTrade(who, character, body, [price], deps) : null;
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded>('play_load', key);
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const last = got.play.ride;
    const handled = last ? [last.request, ...(last.past ?? [])] : [];
    const done = handled.includes(ids.request);
    const opened = open(got.state, got.play, got.now, got.last, rand);
    const { ledger } = opened;
    const answer = (result: RideResult, state: Raw) => ({ ...settled(got, opened, state), result });
    if (done) return answer('ok', got.state);
    const { zone: from, player: { level, gold } } = ledger;
    const result = ledger.ride(to, price);
    if (result !== 'ok') return answer(result, got.state);
    ledger.play.ride = { request: ids.request, to: to as ZoneId, past: handled.slice(0, PAST_RIDES - 1) };
    ledger.play.rides = [...(ledger.play.rides ?? []), { at: got.now, from, to: to as ZoneId, fare: price as number, rev: FARE_REV, level, gold, ...(isRideWay(by) ? { by } : {}) }].slice(-MOST_RIDES);
    const state = ledger.result();
    const saved = await rpc<string>('play_commit', { ...key, base_rev: got.rev, base_seq: got.seq, new_seq: got.seq, at_ms: got.now, new_state: state, new_play: ledger.play, log: null, rejects: null });
    if (saved === 'conflict') continue;
    if (saved !== 'ok') return { error: saved };
    return answer('ok', state);
  }
  return { error: 'busy' };
}

type Shelf = Omit<PedlarView, 'goods'> & { goods: PedlarGood[] | null };
/** 이번 입고의 상품. 아직 아무도 보지 않았으면 여기서 정해 적는다. 함께 연 사람이 있어도 DB가 먼저 적힌 하나만 남긴다 */
async function stocked(who: string, seen: Shelf, { rpc, rand }: PlayDeps): Promise<PedlarView> {
  const shelf = seen.goods ? seen : await rpc<Shelf>('pedlar_open', { who, new_period: pedlarPeriod(seen.now), goods: rollRestock(rand) });
  return { ...shelf, goods: shelf.goods ?? [] };
}

/**
 * 보따리상의 상품을 보거나(slot이 없음) 산다. 값과 남은 수는 언제나 DB의 것을 쓰며, 기기가 본 값과 다르면 팔지 않는다.
 */
async function pedlar(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const { slot, period, count, price } = body;
  if (slot === undefined) return { result: 'ok', pedlar: await stocked(who, await rpc<Shelf>('pedlar_view', { who }), deps) };
  const ids = await readTrade(who, character, body, [slot, period, count, price], deps);
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded & { done: boolean; pedlar: Shelf }>('pedlar_load', { ...key, request: ids.request });
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const opened = open(got.state, got.play, got.now, got.last, rand);
    const shelf = await stocked(who, got.pedlar, deps);
    const answer = (result: PedlarResult, state: Raw, view: PedlarView) => ({ ...settled(got, opened, state), result, pedlar: view });
    if (got.done) return answer('ok', got.state, shelf);
    const { player } = opened.ledger;
    const good = shelf.goods.find((g) => g.slot === slot);
    const n = count as number;
    const why = checkPedlar(player, shelf.period === period ? good : undefined, n, price as number);
    if (why !== 'ok') return answer(why, got.state, shelf);
    player.gold -= good!.price * n;
    player.inventory.put({ itemId: good!.itemId, count: n, enhancementLevel: 0 });
    const state = opened.ledger.result();
    const saved = await rpc<string>('pedlar_commit', { ...key, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: opened.ledger.play, request: ids.request, buy_period: period, buy_slot: slot, buy_count: n });
    if (saved === 'conflict') continue;
    const now = await rpc<Shelf>('pedlar_open', { who, new_period: -1, goods: [] });
    const view = { ...now, goods: now.goods ?? [] };
    // 읽은 뒤에 다른 사람이 먼저 샀다.
    if (saved === 'closed' || saved === 'sold_out' || saved === 'limit') return answer(saved, got.state, view);
    if (saved !== 'ok') return { error: saved };
    return answer('ok', state, view);
  }
  return { error: 'busy' };
}

/**
 * 거래 게시판. 아이템을 맡기며 글을 올리거나(sell), 맡아 둔 것을 사거나(buy), 판 대금과 팔지 못한 아이템을 찾는다(collect).
 * 아이템과 값은 언제나 저장된 글의 것을 쓴다. 여럿이 함께 사도 DB가 글을 잠그므로 한 사람만 산다.
 * 같은 요청 번호를 다시 보내면 다시 처리하지 않고 그 글의 번호만 알려 준다.
 */
async function market(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const { action, post, uid, item, level, count, price, title, text } = body;
  const sell = action === 'sell' && typeof item === 'string' && typeof title === 'string' && typeof text === 'string';
  const numbers = sell ? [uid, level, count, price] : action === 'buy' ? [post, price] : action === 'collect' ? [post] : [null];
  const ids = await readTrade(who, character, body, numbers, deps);
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded & { done: number | null; sale: Sale | null }>('market_load', { ...key, request: ids.request, post: sell ? null : post });
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const opened = open(got.state, got.play, got.now, got.last, rand);
    const answer = (result: MarketResult, state: Raw, at: number | null) => ({ ...settled(got, opened, state), result, post: at });
    if (got.done) return answer('ok', got.state, got.done);
    const { player } = opened.ledger;
    const offer = { itemId: item as string, enhancementLevel: level as number, count: count as number, price: price as number };
    const put = sell ? consign(player, uid as number, offer) : null;
    const result = put?.result ?? (action === 'buy' ? buySale(player, got.sale, price as number) : collectSale(player, got.sale));
    if (result !== 'ok') return answer(result, got.state, null);
    const state = opened.ledger.result();
    const args = { ...key, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: opened.ledger.play, request: ids.request };
    const saved = put ? await rpc<{ result: string; post?: number }>('market_list', { ...args, title, body: text, offer: { ...offer, id: put.id } })
      : { result: await rpc<string>(action === 'buy' ? 'market_buy' : 'market_collect', { ...args, post, ...(action === 'buy' ? { paid: price } : {}) }), post: post as number };
    if (saved.result === 'conflict') continue;
    if (saved.result === 'ok') return answer('ok', state, saved.post ?? null);
    // 읽은 뒤에 팔렸거나 값이 바뀌었거나, 글의 한도에 걸렸다.
    if (['text', 'many', 'slow', 'missing', 'old', 'own', 'closed', 'price'].includes(saved.result)) return answer(saved.result as MarketResult, got.state, null);
    return { error: saved.result };
  }
  return { error: 'busy' };
}

/**
 * 관리자 상점. 아이템을 값을 받지 않고 관리자가 지금 쓰는 캐릭터에게 준다. 관리자인지는 읽을 때와 저장할 때 DB가 확인한다.
 * 지급품에는 표시가 붙어 팔거나 창고에 넣을 수 없다. 같은 요청 번호를 다시 보내면 한 번만 준다.
 */
async function grant(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const { item, count } = body;
  const ids = typeof item === 'string' ? await readTrade(who, character, body, [count], deps) : null;
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<Loaded & { denied?: boolean; done: boolean }>('grant_load', { ...key, request: ids.request });
    if (got.denied) {
      await rpc('play_reject', { who, character_id: character, why: 'denied', detail: JSON.stringify({ op: 'grant', item, count }).slice(0, 300) });
      return { result: 'denied' };
    }
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const opened = open(got.state, got.play, got.now, got.last, rand);
    const answer = (result: AdminGrantResult, state: Raw) => ({ ...settled(got, opened, state), result });
    if (got.done) return answer('ok', got.state);
    const result = grantItem(opened.ledger.player.inventory, item as string, count as number);
    if (result !== 'ok') return answer(result, got.state);
    const state = opened.ledger.result();
    const saved = await rpc<string>('grant_commit', { ...key, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: opened.ledger.play, request: ids.request, item, amount: count });
    if (saved === 'conflict') continue;
    if (saved === 'denied') return { result: 'denied' };
    if (saved !== 'ok') return { error: saved };
    return answer('ok', state);
  }
  return { error: 'busy' };
}

interface ArtsLoaded extends Loaded { denied?: boolean; done: boolean; test: { at: number; kept: Raw } | null; log: ArtLog[] }
/**
 * 관리자의 무공 시험. 관리자인지는 읽을 때와 저장할 때 DB가 확인하고, 관리자 자신의 시험 캐릭터만 바꾼다.
 * 시험을 시작할 때 무공 기록을 떠 두고 끝내면 그대로 되돌린다. 같은 요청 번호를 다시 보내면 한 번만 처리한다.
 */
async function arts(who: string, character: string, body: Record<string, unknown>, deps: PlayDeps): Promise<object> {
  const { rpc, rand } = deps;
  const ids = await readTrade(who, character, body, [], deps);
  if (!ids) return { error: 'form' };
  const key = { who, character_id: character, play_session: ids.session };
  for (let i = 0; i < RETRIES; i++) {
    const got = await rpc<ArtsLoaded>('arts_load', { ...key, request: ids.request });
    if (got.denied) {
      const { action, skill, stage } = body;
      await rpc('play_reject', { who, character_id: character, why: 'denied', detail: JSON.stringify({ op: 'arts', action, skill, stage }).slice(0, 300) });
      return { result: 'denied', testing: null, log: [] };
    }
    if (got.error) return { error: got.error };
    if (outdated(got.state.classId as ClassId, body.v)) return { error: 'update' };
    const seen = (result: ArtResult) => ({ result, testing: got.test?.at ?? null, log: got.log });
    const ask: ArtAsk | null = readArtAsk(body, got.state.classId as ClassId);
    if (!ask) return seen('invalid');
    if (ask.action === 'look') return seen('ok');
    const opened = open(got.state, got.play, got.now, got.last, rand);
    if (got.done) return { ...settled(got, opened, got.state), ...seen('ok') };
    if (ask.action === 'begin' ? got.test : !got.test) return seen(ask.action === 'begin' ? 'same' : 'idle');
    const plain = ask.action === 'begin' || ask.action === 'end';
    const { result, from, to } = plain ? { result: 'ok' as const, from: 0, to: 0 } : changeArt(opened.ledger.player, ask);
    if (result !== 'ok') return seen(result);
    const state = ask.action === 'end' ? withArts(got.state, got.test!.kept) : opened.ledger.result();
    const saved = await rpc<string>('arts_commit', { ...key, base_rev: got.rev, base_seq: got.seq, at_ms: got.now, new_state: state, new_play: opened.ledger.play, request: ids.request, act: ask.action, art: ask.skill ?? null, from_stage: from, to_stage: to });
    if (saved === 'conflict') continue;
    if (saved === 'denied') return { result: 'denied', testing: null, log: [] };
    if (saved !== 'ok') return { error: saved };
    const log: ArtLog[] = [{ at: got.now, action: ask.action, skill: ask.skill ?? null, from, to }, ...got.log].slice(0, 30);
    return { ...settled(got, opened, state), result, testing: ask.action === 'begin' ? got.now : ask.action === 'end' ? null : got.test!.at, log };
  }
  return { error: 'busy' };
}
