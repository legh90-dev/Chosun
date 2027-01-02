import { describe, expect, it, vi } from 'vitest';
import { IMAGES } from '../../src/assets/manifest';
import { articleText, buildGuide, FIRST_TIPS, gradeChances, obtainable, searchGuide, WORDS, wordsIn, type Article, type GuideIcon } from '../../src/data/guide';
import { CLASSES } from '../../src/data/classes';
import { ENHANCE, ENHANCE_BONUS, MAX_ENHANCE } from '../../src/data/enhance';
import { fareOf } from '../../src/data/fares';
import { EQUIP_SLOTS, GRADES, ITEMS, bulkSellKind, itemDef, usableBy, type EquipmentItem } from '../../src/data/items';
import { ART_NEED, ART_OPEN } from '../../src/data/mastery';
import { PEDLAR_MS, rollRestock } from '../../src/data/pedlar';
import { fixedGoods, randomPool, SHOP_GRADES } from '../../src/data/shop';
import { DISCIPLINES, SKILLS, skillsOf } from '../../src/data/skills';
import { STAT_KEYS, STAT_LABEL } from '../../src/data/stats';
import { ZONES } from '../../src/data/zones';
import { STORAGE_SIZE } from '../../src/online/storage';
import { WINS_TO_LEAVE } from '../../src/systems/BossDirector';
import { firstTime } from '../../src/systems/tips';
import { MAX_CHARACTERS } from '../../src/systems/roster';
import { goodId, goodPassword } from '../../src/ui/authRules';
import { itemIcon, SKILL_ICON } from '../../src/ui/icons';

// 그림 이름표만 보면 되므로 화면이 필요한 부분은 부르지 않는다.
vi.mock('../../src/assets/textures', () => ({ imageRef: () => [] }));

const who = { classId: 'archer', town: true, online: true } as const;
const all = (['archer', 'swordsman'] as const).flatMap((classId) => [true, false].flatMap((town) => [true, false].map((online) => buildGuide({ classId, town, online }))));
const guide = buildGuide(who);
const article = (id: string, g = guide): Article => g.flatMap((c) => c.articles).find((a) => a.id === id)!;
const rows = (id: string, nth = 0): string[][] => article(id).blocks.filter((b) => b.kind === 'table')[nth].rows.map((r) => r.map((c) => (typeof c === 'string' ? c : c.text)));
const body = (id: string): string => articleText(article(id));

describe('가이드의 뼈대', () => {
  it('지시서의 여덟 갈래와 용어 풀이가 있다', () => {
    expect(guide.map((c) => c.id)).toEqual(['start', 'battle', 'gear', 'forge', 'grade', 'art', 'goods', 'map', 'word']);
  });
  it('항목의 이름표가 겹치지 않고 빈 글이 없으며 표의 칸 수가 맞는다', () => {
    for (const g of all) {
      const list = g.flatMap((c) => c.articles);
      expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
      for (const a of list) {
        expect(a.blocks.length, a.id).toBeGreaterThan(0);
        expect(articleText(a), a.id).not.toMatch(/undefined|NaN|null|Infinity|\[object/);
        for (const b of a.blocks) if (b.kind === 'table') {
          expect(b.rows.length, a.id).toBeGreaterThan(0);
          for (const r of b.rows) expect(r.length, `${a.id}: ${JSON.stringify(r)}`).toBe(b.head.length);
        }
      }
    }
  });
  it('그림은 모두 게임에 있는 것이다', () => {
    const key = (i: GuideIcon) => ('item' in i ? itemIcon(itemDef(i.item)) : 'skill' in i ? SKILL_ICON[i.skill] : i.ui);
    for (const g of all) for (const c of g) for (const icon of [c.icon, ...c.articles.flatMap((a) => [...(a.icon ? [a.icon] : []), ...a.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.flat().flatMap((x) => (typeof x !== 'string' && x.icon ? [x.icon] : [])) : []))])]) expect(IMAGES, key(icon)).toHaveProperty(key(icon));
  });
  it('첫 안내가 가리키는 글이 모두 있다', () => {
    for (const { article: id } of Object.values(FIRST_TIPS)) expect(article(id), id).toBeTruthy();
  });
});

describe('구현된 것만 적는다', () => {
  it('이용자끼리 사고파는 법은 게시판이 열리는 온라인에서만 보인다', () => {
    const has = (town: boolean, online: boolean) => buildGuide({ classId: 'archer', town, online }).some((c) => c.articles.some((a) => a.id === 'market'));
    expect([has(true, true), has(true, false), has(false, true)]).toEqual([true, false, false]);
    expect(body('market')).toContain('10편');
  });
  it('얻을 수 없는 신화 무기, 준비 중인 직업, 없는 기능은 적지 않는다', () => {
    const closed = [...ITEMS.values()].filter((i) => ['chiljido', 'taejoBow'].includes(i.id)).map((i) => i.name);
    expect(closed).toHaveLength(2);
    for (const g of all) {
      // 해안의 몬스터 '일본 승려'는 직업이 아니다.
      const text = g.flatMap((c) => c.articles).map(articleText).join(' ').replaceAll('일본 승려', '');
      for (const word of [...closed, ...Object.values(CLASSES).filter((c) => !c.playable).map((c) => `${c.name} `), '의뢰', '퀘스트', '파티', '문파', '거래소', '장비 수리', '내구도', '강화 보호', '관리자 상점', '개발자', '시험 계정']) expect(text, word).not.toContain(word);
    }
  });
  it('본보기로 든 장비는 모두 사냥이나 상점에서 나온다', () => {
    for (const classId of ['archer', 'swordsman'] as const) {
      const have = new Set([...obtainable(classId)].map((id) => itemDef(id).name));
      const other = obtainable(classId === 'archer' ? 'swordsman' : 'archer');
      for (const id of other) have.add(itemDef(id).name);
      for (const c of buildGuide({ ...who, classId })) if (c.id === 'grade' || c.id === 'gear') for (const a of c.articles) for (const b of a.blocks) if (b.kind === 'table') for (const x of b.rows.flat()) if (typeof x !== 'string' && x.icon && 'item' in x.icon) expect(have.has(x.text), x.text).toBe(true);
    }
  });
  it('열 단계 숙련은 열린 무공만 적는다', () => {
    for (const { id } of Object.values(CLASSES)) if (CLASSES[id].playable) for (const s of skillsOf(id)) expect(body('art-stage').includes(SKILLS[s].skillName), s).toBe(ART_OPEN.has(s));
  });
  it('마을이 없는 판에는 대장간과 팔도 지도를, 온라인이 아닌 판에는 가입을 적지 않는다', () => {
    const solo = buildGuide({ classId: 'archer', town: false, online: false });
    expect(solo.some((c) => c.id === 'forge')).toBe(false);
    expect(articleText(article('ride', solo))).not.toMatch(/팔도 지도|역참|미니맵/);
    expect(articleText(article('account', solo))).not.toContain('비밀번호');
    expect(articleText(article('account', buildGuide({ ...who, online: false })))).toContain('이 기기에만');
  });
});

describe('적은 수치가 게임과 같다', () => {
  it('강화: 확률, 부서짐, 상한, 예전 고강화', () => {
    expect(rows('forge-rate').map((r) => [r[0], r[1], r[2].includes('부서')])).toEqual([['+1', '100%', false], ['+2', '100%', false], ['+3', '100%', false], ['+4', '70%', true], ['+5', '70%', true], ['+6', '70%', true], ['+7', '40%', true]]);
    expect(ENHANCE).toHaveLength(MAX_ENHANCE);
    expect(rows('forge-limit').map((r) => r[0])).toEqual(ENHANCE_BONUS.slice(MAX_ENHANCE + 1).map((_, i) => `+${MAX_ENHANCE + 1 + i}`));
  });
  it('등급: 게임에 있는 일곱 가지뿐이고 확률이 드롭표와 같다', () => {
    expect(guide.find((c) => c.id === 'grade')!.articles.slice(1).map((a) => a.title)).toEqual(Object.values(GRADES).map((g) => g.name));
    expect(gradeChances('legend').map((g) => g.rank)).toEqual(['midboss', 'boss']);
    expect(gradeChances('mythic').map((g) => g.rank)).toEqual(['boss']);
    expect(gradeChances('hero').map((g) => g.rank)).toEqual(['normal', 'midboss', 'boss']);
    expect(Object.keys(GRADES).filter((g) => (SHOP_GRADES as readonly string[]).includes(g)).at(-1)).toBe('rare');
  });
  it('일반 등급의 상점 장비는 언제나 있고, 유니크는 모두 능력치가 둘 이상이다', () => {
    const always = fixedGoods('equipment', 'archer');
    for (const i of ITEMS.values()) if (i.type === 'equipment' && i.grade === 'common' && usableBy(i, 'archer')) expect(always, i.name).toContain(i.id);
    for (const id of always) if (itemDef(id).grade !== 'common') expect(body(`grade-${itemDef(id).grade}`)).toContain(itemDef(id).name);
    for (const i of ITEMS.values()) if (i.type === 'equipment' && i.grade === 'unique') expect(Object.keys(i.stats).length, i.name).toBeGreaterThan(1);
  });
  it('무공: 단계별 횟수와 무형검의 수련', () => {
    expect(rows('art-stage').slice(0, -1).map((r) => r[2])).toEqual(ART_NEED.map((n) => `${n.toLocaleString()}번`));
    expect(rows('art-drill')).toHaveLength(DISCIPLINES.muhyeong!.length);
  });
  it('비법서를 파는 곳', () => {
    for (const classId of ['archer', 'swordsman'] as const) for (const s of skillsOf(classId)) {
      const id = `book_${s}`;
      const text = articleText(article(`art-${s}`));
      if (text.includes('언제나')) expect(fixedGoods('book', classId), s).toContain(id);
      else expect(randomPool('book', classId).map((p) => p.item), s).toContain(id);
    }
  });
  it('이동 비용은 실제로 내는 값 가운데 하나다', () => {
    const shown = new Map(rows('ride').map((r) => [r[0], r.slice(1)]));
    for (const from of ZONES) for (const to of ZONES) if (from !== to) expect(shown.get(to.name)).toContain(`${fareOf(from.id, to.id).toLocaleString()}냥`);
  });
  it('손으로 적은 규칙', () => {
    expect(body('account')).toContain(`${MAX_CHARACTERS}명까지`);
    expect([goodId('abcd'), goodId('abc'), goodId('a'.repeat(16)), goodId('a'.repeat(17)), goodId('ab-cd'), goodPassword('1234567'), goodPassword('12345678')]).toEqual([true, false, true, false, false, false, true]);
    expect(body('storage')).toContain(`${STORAGE_SIZE}칸`);
    expect(PEDLAR_MS).toBe(6 * 3600_000);
    expect(rollRestock(() => 0.5).filter((g) => { const d = itemDef(g.itemId); return d.type === 'equipment' && d.grade === 'rare'; })).toHaveLength(3);
    expect(WINS_TO_LEAVE).toBe(2);
    for (const id of ['starIron', ...[...ITEMS.values()].filter((i) => i.type === 'scroll').map((i) => i.id)]) expect(bulkSellKind(itemDef(id))).toBe('never');
  });
  it('장비 칸마다 적은 능력치는 그 칸의 장비에 가장 흔한 것이다', () => {
    for (const [i, slot] of EQUIP_SLOTS.entries()) {
      const gear = [...ITEMS.values()].filter((g): g is EquipmentItem => g.type === 'equipment' && g.slot === slot && usableBy(g, 'archer'));
      const often = STAT_KEYS.map((k) => [STAT_LABEL[k], gear.filter((g) => g.stats[k]).length / gear.length] as const);
      for (const word of rows('slots')[i][2].split(', ')) expect(often.find(([l]) => l.startsWith(word))?.[1] ?? 0, `${slot} ${word}: ${JSON.stringify(often.filter(([, n]) => n > 0))}`).toBeGreaterThan(0.2);
    }
  });
});

describe('단추 이름이 화면과 같다', () => {
  const files = import.meta.glob<string>(['../../src/ui/**/*.ts', '../../src/data/town.ts'], { query: '?raw', import: 'default', eager: true });
  const src = (f: string) => files[`../../${f}`];
  it.each([
    ['account', 'src/ui/AuthScreen.ts', ['회원가입', '가입하기']], ['account', 'src/ui/CharacterSelect.ts', ['캐릭터 생성', '만들기', '게임 시작']],
    ['attributes', 'src/ui/menu/GameMenu.ts', ['스텟 투자', '추천 배분']], ['wear', 'src/ui/menu/GameMenu.ts', ['장착', '해제']], ['keep-gear', 'src/ui/menu/GameMenu.ts', ['정렬']],
    ['sell', 'src/ui/menu/GameMenu.ts', ['여러 개 팔기', '선택 아이템 판매']], ['controls', 'src/ui/SettingsPanel.ts', ['HUD 크기와 투명도']], ['art-stage', 'src/ui/SettingsPanel.ts', ['무공 이펙트']],
    ['forge-how', 'src/data/town.ts', ['장비 강화하기']], ['ride', 'src/ui/WorldMap.ts', ['이동하기']],
  ])('%s: %s', (id, file, labels) => {
    for (const l of labels) {
      expect(src(file), l).toContain(l);
      expect(body(id), l).toContain(l);
    }
  });
});

describe('찾기와 낱말', () => {
  const first = (q: string) => searchGuide(guide, q)[0]?.article.id;
  it('제목, 본문, 비슷한 말로 찾는다', () => {
    expect(first('자동사냥')).toBe('auto');
    expect(first('강화 확률')).toBe('forge-rate');
    expect(first('신화')).toBe('grade-mythic');
    expect(first('공유창고')).toBe('storage');
    expect(first('오토')).toBe('auto');
    expect(searchGuide(guide, '산군').length).toBeGreaterThan(0);
  });
  it('빈 말은 아무것도, 없는 말은 빈 목록을 돌려준다', () => {
    expect(searchGuide(guide, '   ')).toEqual([]);
    expect(searchGuide(guide, '우주선')).toEqual([]);
  });
  it('찾은 대목에 찾은 말이 있다', () => {
    for (const q of ['운철', '이무기', '40%']) for (const f of searchGuide(guide, q)) expect((f.near + articleText(f.article) + f.category.name).replace(/\s/g, '')).toContain(q);
  });
  it('글에 나온 낱말만 뜻을 붙인다', () => {
    expect(wordsIn(article('monster')).map(([w]) => w)).toEqual(expect.arrayContaining(['준보스', '보스']));
    for (const a of guide.flatMap((c) => c.articles)) for (const [w] of wordsIn(a)) expect(articleText(a)).toContain(w);
    expect(new Set(WORDS.map(([w]) => w)).size).toBe(WORDS.length);
  });
});

describe('처음 한 번만 보이는 안내', () => {
  it('한 번 보면 다시 나오지 않고, 저장소를 쓸 수 없으면 나오지 않는다', () => {
    const kept = new Map<string, string>();
    const before = globalThis.localStorage;
    const set = (v: unknown) => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
    try {
      set({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
      expect([firstTime('forge'), firstTime('forge'), firstTime('bag')]).toEqual([true, false, true]);
      kept.set('chosun-rpg-tips', '{깨진');
      expect(firstTime('shop')).toBe(false);
      set({ getItem: () => { throw new Error('막힘'); } });
      expect(firstTime('zone')).toBe(false);
    } finally {
      set(before);
    }
  });
});
