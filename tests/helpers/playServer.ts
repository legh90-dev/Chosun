import { play } from '../../supabase/functions/play/play';
import type { PlayState } from '../../src/online/growth';
import type { Raw } from '../../src/systems/save';
import { seeded } from './archerTrace';

type Args = Record<string, unknown>;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/**
 * play_enter, play_load, play_commit을 메모리에서 흉내 낸다. 규칙(play.ts)은 진짜다.
 * 진짜 DB로는 tests/server/play.mjs가 시험한다.
 */
export class MemoryDb {
  state: Raw;
  rev = 1;
  session = '';
  seq = 0;
  play: PlayState | null = null;
  last = 0;
  readonly log: { session: string; seq: number; changes: Record<string, unknown> }[] = [];
  readonly rejects: [string, string][] = [];
  private sessions = 0;
  private readonly rand = seeded(5);

  constructor(state: Raw, private readonly now: () => number) {
    this.state = copy(state);
  }

  handle(body: unknown): Promise<object> {
    return play('u1', copy(body), { rand: this.rand, rpc: async (name, args) => copy(this.rpc(name, args)) as never });
  }

  private rpc(name: string, args: Args): unknown {
    const { now } = this;
    if (name === 'play_enter') {
      this.session = `00000000-0000-0000-0000-${String(++this.sessions).padStart(12, '0')}`;
      return { session: this.session, rev: this.rev, state: this.state, play: this.play, now: now() };
    }
    if (name === 'play_reject') return null;
    if (args.play_session !== this.session) return name === 'play_load' ? { error: 'taken_over' } : 'taken_over';
    if (name === 'play_load') return { rev: this.rev, state: this.state, seq: this.seq, play: this.play, last: this.last, now: now() };
    if (args.base_rev !== this.rev) return 'conflict';
    // 진짜 기록표는 (접속, 번호)마다 한 줄만 받고, 넘으면 저장을 통째로 되돌린다.
    if (args.log && this.log.some((l) => l.session === this.session && l.seq === args.new_seq)) throw new Error('play_log_character_id_session_seq_key');
    this.rev++;
    this.state = copy(args.new_state as Raw);
    this.play = copy(args.new_play as PlayState);
    this.seq = args.new_seq as number;
    this.last = args.at_ms as number;
    if (args.log) this.log.push({ session: this.session, seq: this.seq, changes: copy((args.log as { changes: Args }).changes) });
    this.rejects.push(...((args.rejects as [string, string][] | null) ?? []));
    return 'ok';
  }
}
