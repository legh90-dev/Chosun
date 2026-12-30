import { ART_STAGES } from '../../data/mastery';
import { classDef } from '../../data/classes';
import { SKILLS, type SkillId } from '../../data/skills';
import { STAGED_LOOKS, artsOfClass, type ArtAction, type ArtAnswer, type ArtLog, type ArtResult } from '../../systems/artsAdmin';
import { withObject } from '../../systems/text';
import { h } from './dom';
import type { TownHost } from './townHost';

const FAIL: Record<Exclude<ArtResult, 'ok'>, string> = {
  denied: '관리자 계정이 아니어서 쓸 수 없습니다', invalid: '바꿀 수 없는 무공이나 단계입니다. 먼저 익혀야 합니다', idle: '먼저 시험 캐릭터로 지정해 주세요', same: '이미 그런 상태입니다',
};
const time = (at: number) => new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const step = (n: number) => (n ? `${n}단계` : '미습득');
const line = ({ at, action, skill, from, to }: ArtLog): string => `${time(at)} ${action === 'begin' ? '시험 시작' : action === 'end' ? '시험을 끝내고 되돌림' : `${SKILLS[skill!].skillName} ${{ learn: '익힘', forget: '초기화', stage: '단계 변경', look: '' }[action]} (${step(from)} → ${step(to)})`}`;

/** 관리자의 무공 시험 창. 권한과 바꾸는 일은 서버가 맡고, 서버가 관리자라고 답하기 전에는 아무 단추도 보이지 않는다. */
export class ArtsView {
  private skill: SkillId;
  private stage = 1;
  private busy = false;
  private seen: ArtAnswer | null = null;
  private failed = false;

  constructor(private readonly host: TownHost, private readonly preview: (skill: SkillId, stage: number) => void) {
    [this.skill] = artsOfClass(host.world.player.classId);
  }

  open(): void {
    void this.ask('look');
  }

  private async ask(action: ArtAction, done = ''): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.host.render();
    try {
      const answer = await this.host.town.arts!({ action, ...(action === 'look' || action === 'begin' || action === 'end' ? {} : { skill: this.skill }), ...(action === 'stage' ? { stage: this.stage } : {}) });
      this.seen = answer;
      this.failed = false;
      if (answer.result !== 'ok') this.host.say(FAIL[answer.result]);
      else if (done) this.host.say(done);
    } catch {
      this.failed = true;
      if (action !== 'look') this.host.say('서버의 답을 받지 못했습니다. 두 번 바뀌지는 않습니다. 이력을 확인해 주세요');
    }
    this.busy = false;
    this.host.render();
  }

  view(): HTMLElement[] {
    const { seen, busy } = this;
    if (!seen || seen.result === 'denied' || this.failed) {
      const text = this.failed ? '불러오지 못했습니다.' : seen ? FAIL.denied : '권한을 확인하고 있습니다.';
      return [h('div', { class: 'body' }, h('div', { class: 'info' }, h('p', { id: 'arts-state', class: 'dim' }, text), this.failed && h('button', { id: 'arts-retry', disabled: busy, onClick: () => this.open() }, '다시 확인')))];
    }
    const { player } = this.host.world;
    const testing = seen.testing !== null;
    const who = `${player.name} (${classDef(player.classId).name})`;
    const entries = artsOfClass(player.classId).map((id) => h('button', { id: `arts-${id}`, class: `entry${id === this.skill ? ' on' : ''}${player.skills.states[id].isLearned ? '' : ' off'}`, onClick: () => { this.skill = id; this.host.render(); } },
      h('span', {}, SKILLS[id].skillName), h('small', {}, player.skills.states[id].isLearned ? `숙련 ${player.skills.artLevel(id) + 1}단계` : '미습득')));
    const target = testing
      ? [h('p', { id: 'arts-target', class: 'testing' }, `시험 캐릭터: ${who}`), h('p', { class: 'dim' }, `${time(seen.testing!)}에 시작. 끝내면 무공이 그때로 돌아갑니다.`),
        h('button', { id: 'arts-end', disabled: busy, onClick: () => this.host.confirm('시험을 끝낼까요?', [`${who}의 무공을 시험 전으로 되돌립니다. 시험하는 동안 익힌 무공과 오른 숙련도는 모두 사라집니다. 레벨, 골드, 아이템은 그대로입니다.`], '끝내고 되돌리기', () => void this.ask('end', '시험 전의 무공으로 되돌렸습니다')) }, '시험 끝내고 되돌리기')]
      : [h('p', { id: 'arts-target' }, `보통 캐릭터: ${who}`), h('p', { class: 'dim' }, '미리 보기만 할 수 있습니다. 무공을 바꾸려면 시험 캐릭터로 지정하세요.'),
        h('button', { id: 'arts-begin', class: 'main', disabled: busy, onClick: () => this.host.confirm('시험 캐릭터로 지정할까요?', [`${who}의 지금 무공 기록을 떠 둡니다. 시험을 끝내면 그대로 되돌립니다.`], '지정하기', () => void this.ask('begin', '시험 캐릭터로 지정했습니다')) }, '이 캐릭터를 시험 캐릭터로 지정')];
    return [h('div', { class: 'body' }, h('div', { class: 'list' }, ...target, ...entries), this.info(testing, seen.log))];
  }

  private info(testing: boolean, log: readonly ArtLog[]): HTMLElement {
    const { player } = this.host.world;
    const { skill: id, busy } = this;
    const s = player.skills.states[id];
    const name = SKILLS[id].skillName;
    const now = s.isLearned ? player.skills.artLevel(id) + 1 : 0;
    const shown = player.skills.masteryLevel(id) + 1;
    const locked = busy || !testing;
    return h('div', { class: 'info' },
      h('h3', {}, name), h('p', { id: 'arts-now' }, `지금 ${step(now)}`),
      id === 'muhyeong' && s.isLearned && shown > now && h('p', { id: 'arts-old', class: 'warn' }, `앞의 수련이 ${shown}단계라 게임에서는 ${shown}단계로 보입니다. 초기화한 뒤 다시 익히면 고른 단계로 보입니다.`),
      !STAGED_LOOKS.includes(id) && h('p', { class: 'dim' }, '이 무공은 아직 모든 단계의 모습이 같습니다. 단계별 모습은 다음 개발에서 만듭니다.'),
      h('div', { class: 'stages' }, ...Array.from({ length: ART_STAGES }, (_, i) => h('button', { id: `arts-stage-${i + 1}`, class: i + 1 === this.stage ? 'on' : '', onClick: () => { this.stage = i + 1; this.host.render(); } }, `${i + 1}`))),
      h('div', { class: 'actions stack' },
        h('button', { id: 'arts-preview', class: 'main', onClick: () => this.preview(id, this.stage) }, `${this.stage}단계 미리 보기 (저장 안 함)`),
        h('div', { class: 'row' }, s.isLearned
          ? h('button', { id: 'arts-set', disabled: locked || now === this.stage, onClick: () => void this.ask('stage', `${withObject(name)} ${this.stage}단계로 바꿨습니다`) }, `${this.stage}단계로 바꾸기`)
          : h('button', { id: 'arts-learn', disabled: locked, onClick: () => void this.ask('learn', `${withObject(name)} 익혔습니다`) }, '익히기'),
        h('button', { id: 'arts-forget', disabled: locked || !s.isLearned, onClick: () => this.host.confirm(`${withObject(name)} 초기화할까요?`, ['익히지 않은 상태로 돌립니다. 숙련도와 수련도 0이 됩니다. 시험을 끝내면 시험 전의 기록으로 돌아옵니다.'], '초기화', () => void this.ask('forget', `${withObject(name)} 초기화했습니다`)) }, '초기화')),
      ),
      h('h3', {}, '이 캐릭터의 작업 이력'), ...(log.length ? log.map((l, i) => h('p', { id: `arts-log-${i}`, class: 'dim' }, line(l))) : [h('p', { id: 'arts-nolog', class: 'dim' }, '아직 없습니다.')]));
  }
}
