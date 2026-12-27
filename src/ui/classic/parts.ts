import type { ClassId } from '../../data/classes';
import { h } from '../menu/dom';
import { CLASS_ART, LOGO } from './art';
import './classic.css';

type Child = Parameters<typeof h>[2];

/** 배경 그림을 깐다. 그림을 바꾸려면 돌려준 것에 paint를 다시 부른다 */
export function gameBackground(url: string): HTMLElement {
  const back = h('div', { class: 'gc-back' });
  paint(back, url);
  return back;
}
export const paint = (back: HTMLElement, url: string): void => {
  back.style.backgroundImage = `url("${url}")`;
};

export function gameLogo(): HTMLImageElement {
  const img = h('img', { class: 'gc-logo' });
  img.src = LOGO;
  img.alt = 'PROJECT CHOSUN RPG';
  img.draggable = false;
  return img;
}

/** 금빛 테를 두른 판. paper는 한지 바탕이다 */
export function gamePanel(props: { id?: string; class?: string; tone?: 'dark' | 'paper' }, ...children: Child[]): HTMLElement {
  return h('section', { id: props.id, class: `gc-panel${props.tone === 'paper' ? ' paper' : ''}${props.class ? ` ${props.class}` : ''}` }, ...children);
}
export const gamePlaque = (text: string, tag: 'h1' | 'h2' = 'h1'): HTMLElement => h(tag, { class: 'gc-plaque' }, text);

export interface ButtonProps {
  id?: string;
  /** main은 화면마다 하나, 가장 중요한 일에 쓴다 */
  kind?: 'main' | 'danger' | 'small';
  submit?: boolean;
  disabled?: boolean;
  onClick?: (e: MouseEvent) => void;
}
export function gameButton({ id, kind, submit, disabled, onClick }: ButtonProps, text: string): HTMLButtonElement {
  const button = h('button', { id, class: `gc-button${kind ? ` ${kind}` : ''}`, disabled, onClick }, text);
  button.type = submit ? 'submit' : 'button';
  return button;
}

const ICONS = {
  person: 'M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 12c6 0 9 3 9 8H3c0-5 3-8 9-8Z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v12H5V10Zm2.5 0h5V7a2.5 2.5 0 0 0-5 0Zm1.3 5v4h2.4v-4Z',
};
export interface InputProps {
  id: string;
  label: string;
  icon?: keyof typeof ICONS;
  hint?: HTMLElement | null;
  attributes?: Partial<HTMLInputElement>;
  onInput: (value: string) => void;
}
/** 이름표가 있는 입력란. 이름표를 눌러도 입력할 수 있다 */
export function gameInput({ id, label, icon, hint, attributes, onInput }: InputProps): HTMLLabelElement {
  const input = h('input', { id });
  Object.assign(input, { type: 'text', spellcheck: false, ...attributes });
  input.setAttribute('autocapitalize', 'none');
  input.addEventListener('input', () => onInput(input.value));
  const box = h('span', { class: 'box' }, input);
  if (icon) box.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ICONS[icon]}"/></svg>`);
  return h('label', { class: 'gc-input' }, h('span', {}, label), box, hint);
}

/** 선택 일러스트에서 얼굴만 잘라 보인다. 그림이 없는 직업은 이름의 첫 글자를 보인다 */
export function classFace(id: ClassId | null, letter: string): HTMLElement {
  const art = id && CLASS_ART[id];
  if (!art) return h('span', { class: 'face' }, letter);
  const face = h('span', { class: 'face' });
  // 그림의 폭을 자리의 4배로 키우고 얼굴이 가운데 오게 민다(높이는 폭의 1.3배)
  const [x, y] = art.face, zoom = 4;
  Object.assign(face.style, { backgroundImage: `url("${art.figure}")`, backgroundSize: `${zoom * 100}%`, backgroundPosition: `${((x * zoom - 0.5) / (zoom - 1)) * 100}% ${((y * zoom * 1.3 - 0.5) / (zoom * 1.3 - 1)) * 100}%` });
  return face;
}
export interface SlotProps {
  id: string;
  classId: ClassId | null;
  letter?: string;
  name: string;
  detail: string;
  mark?: string | false;
  picked?: boolean;
  empty?: boolean;
  disabled?: boolean;
  onClick: () => void;
}
/** 목록의 한 자리. 캐릭터, 빈 자리, 직업 고르기에 함께 쓴다 */
export function characterSlot({ id, classId, letter, name, detail, mark, picked, empty, disabled, onClick }: SlotProps): HTMLButtonElement {
  const slot = h('button', { id, class: `gc-slot entry${picked ? ' on' : ''}${empty ? ' empty new' : ''}`, disabled, onClick },
    classFace(classId, letter ?? name.slice(0, 1)), h('span', {}, h('b', {}, name), detail && h('small', {}, detail)), mark && h('em', {}, mark));
  slot.type = 'button';
  slot.setAttribute('aria-pressed', String(Boolean(picked)));
  return slot;
}

export interface Bar {
  label: string;
  value: string;
  /** 0~1 */
  fill: number;
}
export interface InfoProps {
  heading: Child;
  description?: string;
  bars?: Bar[];
  facts?: [string, string][];
}
/** 고른 캐릭터나 직업의 이름, 소개, 능력치 막대, 그 밖의 값 */
export function characterInfoPanel({ heading, description, bars, facts }: InfoProps, ...rest: Child[]): HTMLElement {
  return gamePanel({ class: 'gc-info card' }, h('div', { class: 'detail' }, heading, description && h('p', { class: 'dim' }, description),
    bars && h('div', { class: 'gc-bars' }, ...bars.flatMap(({ label, value, fill }) => [h('span', {}, label), h('i', { style: `--fill:${Math.round(fill * 100)}%` }), h('b', {}, value)])),
    facts && h('dl', { class: 'gc-facts' }, ...facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))), ...rest));
}
