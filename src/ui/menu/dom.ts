type Child = Node | string | number | null | false | undefined;
interface Props {
  class?: string;
  style?: string;
  /** 자동 테스트와 상태 유지에서 요소를 찾는 이름 */
  id?: string;
  disabled?: boolean;
  onClick?: (e: MouseEvent) => void;
}

/** HTML 요소를 만든다. 글자는 언제나 텍스트로만 들어간다. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.style) el.style.cssText = props.style;
  if (props.id) el.dataset.id = props.id;
  if (props.disabled) el.setAttribute('disabled', '');
  if (props.onClick) el.addEventListener('click', (e) => props.onClick!(e as MouseEvent));
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'number' ? `${c}` : c);
  return el;
}
