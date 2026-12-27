import { PREVIEW_NOTE } from '../data/features';
import { h } from './menu/dom';
import './preview.css';

/** 운영 게임과 헷갈리지 않게 화면에 늘 띄워 두는 표시. 누름을 가로막지 않는다 */
export function previewBadge(): void {
  const badge = h('div', {}, '개발용 시험판');
  badge.id = 'preview-badge';
  document.getElementById('game')!.append(badge);
  document.title = `[시험판] ${document.title}`;
}

/** 서버가 있어야 하는 창에 대신 보이는 안내 */
export const previewNotice = (): HTMLElement => h('div', { id: 'preview-note', class: 'preview-note' }, h('p', {}, PREVIEW_NOTE));
