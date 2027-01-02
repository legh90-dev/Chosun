import shifts from '../../src/assets/swordsmanShift.json';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const { sheets, pages } = JSON.parse(readFileSync('src/assets/atlas.json', 'utf8'));
const GEAR = { archer: ['hornBow', 'rareBow', 'heroBow', 'legendBow', 'flameBow', 'tigerBow', 'taejoBow'], swordsman: ['ironSword', 'rareSword', 'heroSword', 'legendSword', 'flameSword', 'tigerSword', 'chiljido'] };
const JOBS = Object.keys(GEAR);
const cells = (name) => Array.from({ length: sheets[name].frames.length / 6 }, (_, i) => sheets[name].frames.slice(i * 6, i * 6 + 6));

it('두 직업의 몸, 조각, 무기가 모두 240px 칸이며 빠진 칸이 없다', () => {
  for (const job of JOBS) for (const [name, count] of [[job, 256], [`${job}Legs`, 64], [`${job}Upper`, 96], ...GEAR[job].map((g) => [g, 256])]) {
    expect(sheets[name].cell, name).toBe(240);
    expect(cells(name).length, name).toBe(count);
    if (!GEAR[job].includes(name)) for (const [i, [, , w, h]] of cells(name).entries()) expect(Math.min(w, h), `${name} ${i}`).toBeGreaterThan(20);
  }
});

it('몸과 무기가 어느 동작에서도 칸의 가장자리에서 잘리지 않는다', () => {
  for (const job of JOBS) for (const name of [job, ...GEAR[job]]) for (const [i, [, , w, h, x, y]] of cells(name).entries()) {
    if (w <= 1 || h <= 1) continue; // 몸에 모두 가린 무기
    expect(Math.min(x, y, 240 - x - w, 240 - y - h), `${name} ${i}`).toBeGreaterThan(0);
  }
});

it('서고, 달리고, 싸우는 동안 발이 땅에 붙어 있다', () => {
  // 발 기준점은 칸 안의 (120, 201). 앞뒤로 벌린 발까지 헤아려 위아래로 조금 여유를 둔다
  for (const job of JOBS) for (const [i, [, , , h, , y]] of cells(job).entries()) {
    const slot = i % 32;
    if (slot >= 26) continue;
    // 게임이 되돌려 그리는 만큼을 더해 화면에 놓이는 자리로 잰다
    const drop = job === 'swordsman' ? shifts.full[i][1] : 0;
    expect(y + h + drop, `${job} ${i}`).toBeGreaterThan(188);
    expect(y + h + drop, `${job} ${i}`).toBeLessThan(226);
  }
});

it('등급 무기는 그림이 모두 다르다', () => {
  for (const job of JOBS) expect(new Set(GEAR[job].map((g) => readFileSync(`public/assets/${sheets[g].page}.webp`).toString('base64'))).size).toBe(GEAR[job].length);
  expect(Object.keys(pages.ui)).toEqual(expect.arrayContaining(['uiPortrait', 'uiPortraitSword', 'uiFigureArcher', 'uiFigureSword', 'itSword', 'itScabbard']));
});

it('궁수의 그림에는 칼과 칼집이 없다', () => {
  expect(readFileSync('tools/art/archer.js', 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, '')).not.toMatch(/sword|scabbard|blade|hwando/i);
});

it('선택 화면의 전신은 공식 원화에서 만든 그림이고, 원화는 그대로 있다', () => {
  for (const job of JOBS) expect(readFileSync(`src/assets/front/${job}.webp`).equals(readFileSync(`art/characters/select/${job}.webp`))).toBe(true);
  expect(readdirSync('art/characters/references')).toEqual(expect.arrayContaining(['archer.png', 'swordsman.png']));
});
