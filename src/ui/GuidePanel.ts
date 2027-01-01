import type Phaser from 'phaser';
import { play } from '../systems/AudioManager';
import type { ImageKey } from '../assets/manifest';
import { buildGuide, searchGuide, wordsIn, type Article, type Block, type Category, type Cell, type GuideFor, type GuideIcon } from '../data/guide';
import { itemDef } from '../data/items';
import { iconUrl, itemIcon, SKILL_ICON } from './icons';
import { h } from './menu/dom';
import './guide.css';

/** 글자 크기의 이만큼보다 넓으면 갈래, 목록, 글을 나란히 놓는다 */
const WIDE = 62;

/** 게임 가이드. 다른 창 위에 겹쳐 뜨고 닫으면 보던 창으로 돌아간다. 여는 동안 게임은 멈춰 있다. */
export class GuidePanel {
  private readonly root = h('div');
  private readonly sheet: HTMLElement;
  private readonly nav = h('nav');
  private readonly list = h('div', { class: 'list', id: 'guide-list' });
  private readonly page = h('article', { id: 'guide-page' });
  private readonly find = h('input', { id: 'guide-find' });
  private guide: Category[] = [];
  private opened = false;
  private category = 'start';
  private article: Article | null = null;
  private wide = false;
  /** 첫걸음 안내를 다시 켠다 */
  onSteps: () => void = () => undefined;

  constructor(private readonly scene: Phaser.Scene, private readonly who: () => GuideFor, private readonly onToggle: (open: boolean) => void) {
    this.root.id = 'guide';
    this.find.type = 'search';
    this.find.placeholder = '찾기 (예: 강화 확률)';
    this.find.setAttribute('aria-label', '가이드에서 찾기');
    this.find.maxLength = 30;
    this.find.autocomplete = 'off';
    this.find.addEventListener('input', () => {
      this.article = null;
      this.render();
    });
    // 글자를 적는 동안 게임의 단축키가 눌리지 않게 한다.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) this.find.addEventListener(type, (e) => {
      e.stopPropagation();
      if (type === 'keydown' && (e.key === 'Escape' || e.key === 'Enter')) this.find.blur();
    });
    const close = h('button', { id: 'guide-close', onClick: () => this.close() }, '✕');
    close.setAttribute('aria-label', '가이드 닫기');
    this.sheet = h('div', { class: 'sheet' }, h('header', {}, h('b', {}, '게임 가이드'), this.find, close), h('div', { class: 'body' }, this.nav, this.list, this.page));
    this.sheet.setAttribute('role', 'dialog');
    this.sheet.setAttribute('aria-label', '게임 가이드');
    this.root.append(this.sheet);
    this.root.addEventListener('click', (e) => e.target === this.root && this.close());
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  toggle(): void {
    if (this.opened) this.close();
    else this.open();
  }

  /** article을 주면 그 항목을 바로 편다. 주지 않으면 지난번에 보던 갈래를 연다. */
  open(article?: string): void {
    if (this.opened) return;
    this.opened = true;
    this.guide = buildGuide(this.who());
    this.find.value = '';
    this.article = null;
    const at = article ? this.guide.find((c) => c.articles.some((a) => a.id === article)) : undefined;
    if (at) {
      this.category = at.id;
      this.article = at.articles.find((a) => a.id === article)!;
    }
    this.root.classList.add('open');
    play('ui-open');
    this.onToggle(true);
    this.fit();
    this.render();
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.find.blur();
    this.root.classList.remove('open');
    this.onToggle(false);
  }

  /** 뒤로가기. 글을 보고 있으면 목록으로, 찾던 중이면 찾기 전으로, 아니면 닫는다. */
  back(): void {
    if (this.article && !this.wide) this.toList();
    else if (this.find.value) {
      this.find.value = '';
      this.article = null;
      this.render();
    } else this.close();
  }

  destroy(): void {
    this.root.remove();
  }

  layout(): void {
    if (!this.opened) return;
    const was = this.wide;
    this.fit();
    if (was !== this.wide) this.render();
  }

  private fit(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const font = Math.min(18, Math.max(14, Math.min(w, height) / 44));
    this.sheet.style.fontSize = `${font}px`;
    this.wide = w / font >= WIDE;
    this.root.classList.toggle('wide', this.wide);
    this.root.classList.toggle('tall', w < height);
    this.root.classList.toggle('short', height < 480);
  }

  private get current(): Category {
    return this.guide.find((c) => c.id === this.category) ?? this.guide[0];
  }

  private toList(): void {
    this.article = null;
    this.render();
  }

  private show(category: string, article: Article | null): void {
    this.category = category;
    this.article = article;
    this.find.blur();
    this.render();
  }

  private img(key: ImageKey): HTMLImageElement {
    const img = h('img');
    img.src = iconUrl(this.scene, key);
    img.alt = '';
    img.draggable = false;
    return img;
  }

  private icon(icon: GuideIcon): HTMLImageElement {
    return this.img('item' in icon ? itemIcon(itemDef(icon.item)) : 'skill' in icon ? SKILL_ICON[icon.skill] : (icon.ui as ImageKey));
  }

  private render(): void {
    const query = this.find.value.trim();
    const { current } = this;
    const scroll = this.list.scrollTop;
    const view = `${query}/${current.id}`;
    // 넓은 화면에서는 오른쪽이 비지 않게 첫 글을 펴 둔다.
    const found = query ? searchGuide(this.guide, query) : [];
    if (this.wide && !this.article) this.article = query ? (found[0]?.article ?? null) : current.articles[0];
    this.root.classList.toggle('reading', this.article !== null);
    this.root.classList.toggle('finding', query !== '');
    this.nav.replaceChildren(...this.guide.map((c) => {
      const b = h('button', { id: `guide-${c.id}`, class: !query && c === current ? 'on' : '', onClick: () => { this.find.value = ''; this.show(c.id, null); } }, this.icon(c.icon), h('span', {}, c.name));
      b.setAttribute('aria-pressed', `${!query && c === current}`);
      return b;
    }));
    const entry = (category: Category, a: Article, note: string) => h('button', { id: `read-${a.id}`, class: a === this.article ? 'on' : '', onClick: () => { if (query) { this.article = a; this.find.blur(); this.render(); } else this.show(category.id, a); } },
      this.icon(a.icon ?? category.icon), h('span', {}, h('b', {}, a.title), h('small', {}, note)));
    this.list.replaceChildren(...(query
      ? [h('p', { class: 'about', id: 'guide-count' }, found.length ? `'${query}' ${found.length}개를 찾았습니다` : `'${query}'에 맞는 글이 없습니다. 짧은 낱말로 다시 찾아 보세요.`), ...found.map((f) => entry(f.category, f.article, `${f.category.name} · ${f.near}`))]
      : [h('p', { class: 'about' }, current.about), ...current.articles.map((a) => entry(current, a, this.brief(a)))]));
    this.list.scrollTop = this.list.dataset.view === view ? scroll : 0;
    this.list.dataset.view = view;
    this.drawPage();
  }

  /** 목록에 보이는 한 줄 */
  private brief(a: Article): string {
    const first = a.blocks.find((b) => b.kind === 'text' || b.kind === 'steps' || b.kind === 'table');
    if (!first) return '';
    if (first.kind === 'text') return first.text;
    return first.kind === 'steps' ? first.items[0] : first.kind === 'table' ? first.head.join(', ') : '';
  }

  private drawPage(): void {
    const { article } = this;
    if (!article) return this.page.replaceChildren();
    const category = this.guide.find((c) => c.articles.includes(article))!;
    const at = category.articles.indexOf(article);
    const step = (to: Article | undefined, id: string, text: (a: Article) => string) => to && h('button', { id, onClick: () => this.show(category.id, to) }, text(to));
    const meaning = h('p', { class: 'meaning', id: 'guide-meaning' });
    const terms = wordsIn(article);
    this.page.replaceChildren(...[
      h('div', { class: 'title' }, !this.wide && h('button', { id: 'guide-back', onClick: () => this.toList() }, '‹ 목록'), h('div', {}, h('small', {}, category.name), h('h2', { id: 'guide-title' }, article.title))),
      ...article.blocks.map((b) => this.block(b)),
      terms.length > 0 && h('div', { class: 'terms' }, h('small', {}, '낱말의 뜻'), h('div', {}, ...terms.map(([word, text]) => h('button', {
        onClick: (e) => {
          const on = (e.currentTarget as HTMLElement).classList.contains('on');
          this.page.querySelectorAll('.terms button').forEach((b) => b.classList.remove('on'));
          if (!on) (e.currentTarget as HTMLElement).classList.add('on');
          meaning.textContent = on ? '' : `${word}: ${text}`;
        },
      }, word))), meaning),
      category.articles.length > 1 && h('div', { class: 'steps' }, step(category.articles[at - 1], 'guide-prev', (a) => `‹ ${a.title}`) ?? h('i'), step(category.articles[at + 1], 'guide-next', (a) => `${a.title} ›`) ?? h('i')),
    ].filter((e) => e !== false));
    this.page.scrollTop = 0;
  }

  private cell(c: Cell): (Node | string)[] {
    if (typeof c === 'string') return [c];
    return [...(c.icon ? [this.icon(c.icon)] : []), h('span', { style: c.color ? `color:${c.color}` : '' }, c.text)];
  }

  private block(b: Block): HTMLElement {
    switch (b.kind) {
      case 'steps-on': return h('button', { id: 'steps-on', class: 'start', onClick: () => this.onSteps() }, b.label);
      case 'text': return h('p', {}, b.text);
      case 'tip': return h('p', { class: 'tip' }, h('b', {}, '도움말'), b.text);
      case 'care': return h('p', { class: 'tip care' }, h('b', {}, '주의'), b.text);
      case 'list': return h('ul', {}, ...b.items.map((t) => h('li', {}, t)));
      case 'steps': return h('ol', {}, ...b.items.map((t) => h('li', {}, t)));
      case 'picture': {
        const img = h('img', { class: 'scene' });
        img.src = `assets/world-scene_${b.scene}.webp`;
        img.alt = b.alt;
        img.draggable = false;
        return img;
      }
      // 표가 화면보다 넓으면 표만 옆으로 밀어 본다.
      case 'table': return h('div', { class: 'table' }, h('table', {}, h('thead', {}, h('tr', {}, ...b.head.map((t) => h('th', {}, t)))),
        h('tbody', {}, ...b.rows.map((r) => h('tr', {}, ...r.map((c, i) => h('td', { class: [i && typeof c === 'string' && /^[+\d,.%~×/-]+(냥|단계|번)?$/.test(c) ? 'num' : '', typeof c !== 'string' && c.icon ? 'pic' : ''].join(' ').trim() }, ...this.cell(c))))))));
    }
  }
}
