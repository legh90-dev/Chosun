import { ART_STAGES } from '../data/mastery';
import { SKILLS, type SkillId } from '../data/skills';
import { artsOfClass } from '../systems/artsAdmin';
import type { ClassId } from '../data/classes';
import { EFFECT_LEVELS, setEffects, settings } from '../systems/settings';
import { h } from './menu/dom';
import { EFFECT_LABEL } from './SettingsPanel';
import './artPreview.css';

/** 1단계부터 10단계까지 이어 볼 때 한 단계를 보여 주는 시간(ms) */
const STEP_MS = 2300;
/** 단계가 오르는 연출은 더 길다 */
const RISE_MS = 3300;

/** rise이면 무공을 쓰는 대신 그 단계에 오르는 연출을 본다 */
export interface ArtPick { skill: SkillId; stage: number; rise: boolean }

/** 무공 미리 보기를 고르는 막대. 열려 있는 동안 진짜 게임은 멈추고, 화면 전체를 덮어 다른 단추가 눌리지 않게 한다. */
export class ArtPreviewBar {
  private root: HTMLElement | null = null;
  private skill!: SkillId;
  private stage = 1;
  private tour = 0;
  private rise = false;

  /** play는 고른 단계로 한 번 보여 준다. 닫으면 null을 준다 */
  constructor(private readonly classId: ClassId, private readonly play: (pick: ArtPick | null) => void, private readonly onClose: () => void) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** 막대가 화면 아래를 가리는 몫(0~1) */
  get cover(): number {
    const bar = this.root?.firstElementChild as HTMLElement | null | undefined;
    return bar ? bar.offsetHeight / this.root!.offsetHeight : 0;
  }

  open(skill: SkillId, stage: number): void {
    if (this.root) return;
    this.root = h('div', { id: 'art-preview' });
    this.root.id = 'art-preview';
    for (const type of ['mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    window.addEventListener('keydown', this.keys, { capture: true });
    document.getElementById('game')!.append(this.root);
    this.skill = skill;
    this.show(stage);
  }

  close(): void {
    if (!this.root) return;
    this.destroy();
    this.play(null);
    this.onClose();
  }

  destroy(): void {
    clearInterval(this.tour);
    this.tour = 0;
    window.removeEventListener('keydown', this.keys, { capture: true });
    this.root?.remove();
    this.root = null;
  }

  private readonly keys = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape') this.close();
  };

  private show(stage: number): void {
    this.stage = stage;
    this.render();
    this.play({ skill: this.skill, stage, rise: this.rise });
  }

  private stop(): void {
    clearInterval(this.tour);
    this.tour = 0;
  }

  private startTour(): void {
    this.stop();
    this.tour = window.setInterval(() => {
      if (this.stage < ART_STAGES) return this.show(this.stage + 1);
      this.stop();
      this.render();
    }, this.rise ? RISE_MS : STEP_MS);
    this.show(1);
  }

  private render(): void {
    const pick = (stage: number) => () => { this.stop(); this.show(stage); };
    this.root!.replaceChildren(h('div', { class: 'bar' },
      h('p', { id: 'preview-title' }, h('b', {}, `${SKILLS[this.skill].skillName} ${this.stage}단계`), `${this.rise ? '에 오르는 연출' : ''} 미리 보기. 저장되지 않으며 게임은 멈춰 있습니다`),
      h('div', { class: 'row arts' }, ...artsOfClass(this.classId).map((id) => h('button', { id: `preview-${id}`, class: id === this.skill ? 'on' : '', onClick: () => { this.stop(); this.skill = id; this.show(this.stage); } }, SKILLS[id].skillName))),
      h('div', { class: 'foot' }, h('div', { class: 'row steps' }, ...Array.from({ length: ART_STAGES }, (_, i) => h('button', { id: `preview-stage-${i + 1}`, class: i + 1 === this.stage ? 'on' : '', onClick: pick(i + 1) }, `${i + 1}`))),
      h('div', { class: 'row' }, h('button', { id: 'preview-again', onClick: pick(this.stage) }, '다시 보기'),
        h('button', { id: 'preview-rise', class: this.rise ? 'on' : '', onClick: () => { this.stop(); this.rise = !this.rise; this.show(this.stage); } }, '성장 연출'),
        h('button', { id: 'preview-level', onClick: () => { this.stop(); setEffects(EFFECT_LEVELS[(EFFECT_LEVELS.indexOf(settings.effects) + 1) % EFFECT_LEVELS.length]); this.show(this.stage); } }, `세기 ${settings.lowSpec ? '저사양' : EFFECT_LABEL[settings.effects].replace('하게', '')}`),
        h('button', { id: 'preview-tour', class: this.tour ? 'on' : '', onClick: () => { if (this.tour) { this.stop(); this.render(); } else this.startTour(); } }, this.tour ? '멈추기' : '이어 보기'),
        h('button', { id: 'preview-close', onClick: () => this.close() }, '닫기')))));
  }
}
