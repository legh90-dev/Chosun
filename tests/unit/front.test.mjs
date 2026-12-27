import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASSES } from '../../src/data/classes';
import { goodPassword, problemOf } from '../../src/ui/authRules';
import { CLASS_ART } from '../../src/ui/classic/art';
import { fitTo } from '../../src/ui/classic/fit';
import { statFill } from '../../src/ui/classic/statFill';

const html = readFileSync('index.html', 'utf8');
const meta = (name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
/** WebP의 가로, 세로와 투명한 곳이 있는지 */
const webp = (path) => {
  const b = readFileSync(path);
  expect(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16)).toBe('RIFFWEBPVP8X');
  return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1, alpha: (b[20] & 16) !== 0 };
};

describe('공유 미리보기', () => {
  it('스크립트를 실행하지 않아도 읽히는 태그가 모두 있다', () => {
    for (const name of ['description', 'og:title', 'og:description', 'og:type', 'og:url', 'og:image', 'og:image:alt']) expect(meta(name), name).toBeTruthy();
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(html).toContain('<link rel="icon"');
    expect(html).toContain('<title>PROJECT CHOSUN RPG</title>');
  });
  it('그림의 주소는 https로 시작하고, 적은 크기가 실제 파일과 같다', () => {
    expect(meta('og:image')).toBe(`${meta('og:url')}og.png`);
    expect(meta('og:url')).toMatch(/^https:\/\//);
    const png = readFileSync('public/og.png');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630']);
    expect(png.length).toBeLessThan(600_000);
  });
});

describe('선택 화면의 그림', () => {
  it('고를 수 있는 직업마다 규격에 맞는 일러스트와 배경이 있다', () => {
    for (const cls of Object.values(CLASSES)) {
      if (!cls.playable) continue;
      expect(CLASS_ART[cls.id], cls.id).toBeDefined();
      expect(webp(`src/assets/front/${cls.id}.webp`)).toEqual({ width: 1000, height: 1300, alpha: true });
      expect(existsSync(`src/assets/front/${cls.id}Yard.webp`)).toBe(true);
    }
  });
  it('쓰지 않는 그림이나 없는 그림을 가리키지 않는다', () => {
    const code = readFileSync('src/ui/classic/art.ts', 'utf8');
    const used = [...code.matchAll(/assets\/front\/([\w.]+)'/g)].map((m) => m[1]).sort();
    expect(used).toEqual(readdirSync('src/assets/front').filter((f) => f.endsWith('.webp')).sort());
  });
  it('능력치 막대는 0과 1 사이이고 값이 크면 길다', () => {
    const base = CLASSES.swordsman.playable && CLASSES.swordsman.stats(100).attack;
    if (!base) throw new Error('검객이 없습니다');
    const list = [0, base, base * 3, base * 1e6].map((v) => statFill('attack', v, 100));
    expect(list[0]).toBe(0);
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]);
    expect(list.at(-1)).toBeLessThanOrEqual(1);
  });
});

describe('로그인과 가입에서 적은 것', () => {
  const ok = { id: 'hong_gd', password: 'password1', again: 'password1' };
  it('로그인은 빈칸만 막는다', () => {
    expect(problemOf({ ...ok, again: '' }, false, false)).toBeNull();
    expect(problemOf({ ...ok, id: ' ' }, false, false)).toBe('empty');
    expect(problemOf({ ...ok, password: '' }, false, false)).toBe('empty');
  });
  it('가입은 서버와 같은 규칙으로 살핀다', () => {
    expect(problemOf(ok, true, true)).toBeNull();
    expect(problemOf({ ...ok, id: ' Hong_GD ' }, true, true)).toBeNull();
    expect(problemOf({ ...ok, again: 'x' }, true, true)).toBe('again');
    expect(problemOf({ ...ok, id: 'abc' }, true, true)).toBe('id');
    expect(problemOf({ ...ok, id: '홍길동이' }, true, true)).toBe('id');
    expect(problemOf({ id: 'abcd', password: 'short', again: 'short' }, true, true)).toBe('password');
    expect(goodPassword('가'.repeat(25))).toBe(false);
    expect(problemOf({ id: 'samesame', password: 'SameSame', again: 'SameSame' }, true, true)).toBe('same');
    expect(problemOf(ok, true, false)).toBe('agree');
  });
  it('화면 코드는 서버에 붙는 코드를 가져오지 않는다', () => {
    for (const file of ['AuthScreen.ts', 'authRules.ts', 'CharacterSelect.ts', 'classic/parts.ts']) expect(readFileSync(`src/ui/${file}`, 'utf8'), file).not.toMatch(/from '.*online\/|fetch\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('화면에 맞추기', () => {
  const limit = { min: 0.78, max: 1.8 };
  it.each([['휴대폰', 844, 390, false, true], ['갤럭시 탭 가로', 1152, 720, false, false], ['PC', 1920, 1080, false, false], ['휴대폰 세로', 390, 844, true, false], ['태블릿 세로', 720, 1152, true, false]])('%s', (_name, w, h, narrow, short) => {
    const fit = fitTo(w, h, limit);
    expect([fit.narrow, fit.short, fit.tiny]).toEqual([narrow, short, false]);
    expect(fit.width * fit.k).toBeCloseTo(w);
    expect(fit.k).toBeGreaterThanOrEqual(limit.min);
  });
  it('글자판이 올라와 낮아지면 적는 칸 위주로 바꾼다', () => expect(fitTo(844, 190, limit).tiny).toBe(true));
});
