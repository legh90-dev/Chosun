import type { World } from './World';
import { classDef } from '../data/classes';
import { dist, type Vec2 } from './math';

/** 처음 시작한 사람이 차례로 해 보는 일. 가이드의 글도 이 목록에서 만든다 */
export const STEP_IDS = ['move', 'out', 'hunt', 'art', 'wear', 'forge'] as const;
export type StepId = (typeof STEP_IDS)[number];
/** 마을이 없는 빌드에서는 마을에서 하는 일을 뺀다 */
export const stepsFor = (town: boolean): StepId[] => STEP_IDS.filter((s) => town || (s !== 'out' && s !== 'forge'));

/** text는 터치, keys는 키보드로 할 때의 한 줄 */
export const STEP_TEXT: Record<StepId, { title: string; text: string; keys?: string }> = {
  move: { title: '움직여 보기', text: '왼쪽 아래 조이스틱을 밀어 걸어 보세요.', keys: 'WASD나 방향키로 걸어 보세요.' },
  out: { title: '사냥터로 나가기', text: '마을 문의 빛나는 자리에 잠시 서 있으면 나갑니다.' },
  hunt: { title: '몬스터 한 마리 잡기', text: '가까이 가서 오른쪽 아래 공격 단추를 누르세요.', keys: '가까이 가서 Space를 누르세요.' },
  art: { title: '무공 배워 끼우기', text: '받은 비법서로 무공을 배우고 빈칸에 끼우세요.' },
  wear: { title: '새 장비 끼우기', text: '주웠거나 상점에서 산 장비를 끼우세요.' },
  forge: { title: '대장간 들르기', text: '마을 대장간에서 강화 창을 열어 보세요.' },
};

/** 어느 캐릭터가 어디까지 했는지를 이 기기에만 적는다. 지워져도 게임의 기록에는 영향이 없다 */
const KEY = 'chosun-rpg-steps';
const KEEP = 30;
const WALK = 3;
interface Note { id: string; done: StepId[]; off: boolean }

function notes(): Note[] {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (!Array.isArray(saved)) return [];
  return saved.filter((n): n is Note => typeof n?.id === 'string' && Array.isArray(n.done)).map((n) => ({ id: n.id, done: n.done.filter((s) => STEP_IDS.includes(s)), off: n.off === true }));
}

/** 첫걸음 안내. 게임을 바꾸지 않고 보기만 하며, 한 일을 차례와 상관없이 적어 아직 하지 않은 첫 일을 알린다. */
export class FirstSteps {
  readonly list: readonly StepId[];
  private note: Note | null = null;
  private last: Vec2 | null = null;
  private walked = 0;

  constructor(private readonly id: string, private readonly world: World, town: boolean) {
    this.list = stepsFor(town);
    try {
      const mine = notes().find((n) => n.id === id);
      if (mine) this.note = mine;
      // 갓 만든 캐릭터에게만 저절로 나온다.
      else if (this.fresh) this.note = { id, done: [], off: false };
    } catch {
      // 적어 둘 수 없으면 들어올 때마다 처음부터 나오므로 저절로는 켜지 않는다.
    }
  }

  private get fresh(): boolean {
    const { level, exp, gold, skills } = this.world.player;
    return level === 1 && exp === 0 && gold === 0 && Object.values(skills.states).every((s) => !s.isLearned);
  }

  /** 지금 알릴 일. 안내가 꺼졌거나 모두 마쳤으면 null */
  get current(): StepId | null {
    const { note } = this;
    return !note || note.off ? null : (this.list.find((s) => !note.done.includes(s)) ?? null);
  }

  /** 넘긴 것까지 포함해 끝까지 갔는지 */
  get finished(): boolean {
    const { note } = this;
    return note !== null && this.list.every((s) => note.done.includes(s));
  }

  get number(): number {
    return this.current ? this.list.indexOf(this.current) + 1 : 0;
  }

  /** 가이드에서 다시 켠다. 처음부터 다시 하되, 이미 배운 무공과 끼운 장비는 한 것으로 친다 */
  start(): void {
    this.note = { id: this.id, done: [], off: false };
    this.walked = 0;
    this.last = null;
    this.save();
  }

  stop(): void {
    if (!this.note) return;
    this.note.off = true;
    this.save();
  }

  /** 그 일을 했다고 적는다. 마지막 일이었으면 true */
  mark(step: StepId): boolean {
    const { note } = this;
    if (!note || note.off || !this.list.includes(step) || note.done.includes(step)) return false;
    note.done.push(step);
    const over = this.current === null;
    if (over) note.off = true;
    this.save();
    return over;
  }

  /** 걷기, 나가기, 무공, 장비는 지금 모습을 보고 안다. 마지막 일을 마쳤으면 true */
  watch(): boolean {
    if (!this.current) return false;
    const { player, inTown } = this.world;
    const { pos } = player;
    // 지역을 옮긴 것은 걸은 것으로 치지 않는다.
    const step = this.last ? dist(this.last, pos) : 0;
    if (step < 1) this.walked += step;
    this.last = { ...pos };
    let over = false;
    if (this.walked >= WALK) over = this.mark('move') || over;
    if (!inTown) over = this.mark('out') || over;
    if ([...player.skills.slots, ...player.skills.passiveSlots].some(Boolean)) over = this.mark('art') || over;
    const { wear } = classDef(player.classId).starter;
    if (Object.values(player.inventory.equipped).some((i) => i && i.itemId !== wear)) over = this.mark('wear') || over;
    return over;
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify([...notes().filter((n) => n.id !== this.id), this.note].slice(-KEEP)));
    } catch {
      // 적지 못해도 이번에 하는 동안에는 그대로 이어진다.
    }
  }
}
