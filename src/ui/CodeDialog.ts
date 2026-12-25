import type { Account } from '../systems/authority';
import { h } from './menu/dom';
import './menu/menu.css';

/** 관리자나 개발자의 인증 코드를 입력받는 창. 글자를 쳐야 하므로 HTML로 만든다. */
export function askCode(account: Account): void {
  document.getElementById('code-dialog')?.remove();
  const input = h('input');
  Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 40, placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX' });
  input.setAttribute('autocapitalize', 'characters');
  input.setAttribute('aria-label', '인증 코드');
  const warn = h('p', { class: 'warn' });
  const ok = h('button', {}, '확인');
  ok.type = 'submit';
  const cancel = h('button', { onClick: () => box.remove() }, '취소');
  cancel.type = 'button';
  const form = h('form', {}, h('h3', {}, '인증 코드 입력'), h('p', {}, '관리자나 개발자 계정의 코드를 입력합니다. 게임을 즐기는 데에는 필요하지 않습니다.'), input, warn, h('div', {}, cancel, ok));
  const box = h('div', {}, form);
  box.id = 'code-dialog';
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    ok.disabled = true;
    warn.textContent = '확인하고 있습니다';
    void account.signIn(input.value).then((result) => {
      if (result === 'ok') return box.remove();
      ok.disabled = false;
      warn.textContent = result === 'wrong' ? '맞지 않는 코드입니다' : '이 주소에서는 코드를 확인할 수 없습니다(https가 필요합니다)';
    });
  });
  // 게임이 글자를 단축키로 받거나 누름을 가져가지 않게 한다.
  for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart', 'pointerdown']) box.addEventListener(type, (e) => e.stopPropagation());
  document.getElementById('game')!.append(box);
  input.focus();
}
