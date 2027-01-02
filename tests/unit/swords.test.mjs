import { expect, it } from 'vitest';
import { hex } from '../../tools/art/heroKit.js';
import { SWORDS, bowOf, shapeOf } from '../../tools/art/swords.js';

/**
 * 무기마다 승인된 디자인(2027-01-02). 기본 검만 휜 환도이고, 등급 검 다섯은 곧은 장검, 칠지도는 원화 그대로다.
 * 완성된 그림에서 실제로 그렇게 보이는지는 tests/e2e/swordsman-motion.mjs가 잰다.
 */
const GRADED = {
  rareSword: { steel: ['#1f4568', '#5d9ccc', '#e6f7ff', '#ffffff'], brass: hex('#c9d6e2'), grip: hex('#24446c'), gripDark: hex('#10203a'), cord: hex('#3f8fd8'), length: 50, width: 1.85, trail: '130,200,255', glow: '90,170,255', glowSize: 5 },
  heroSword: { steel: ['#3d2263', '#8f63c8', '#f4e6ff', '#ffffff'], brass: hex('#e0b250'), grip: hex('#40206a'), gripDark: hex('#1d0d36'), cord: hex('#a24ae0'), length: 50, width: 2, guard: 4.8, collar: 3, gem: '#e58aff', trail: '205,140,255', glow: '180,90,255', glowSize: 8 },
  legendSword: { steel: ['#8a5f1c', '#e2bc5c', '#fffbe4', '#ffffff'], brass: hex('#ffe08a'), grip: hex('#1f6a56'), gripDark: hex('#0d3128'), cord: hex('#2fae86'), length: 50, width: 2.1, guard: 5.2, collar: 4, inlay: '#1f7a60', gem: '#58f0b8', trail: '255,220,120', glow: '255,200,80', glowSize: 10 },
  flameSword: { steel: ['#5a120c', '#d8482a', '#ffe6a0', '#fff6d8'], brass: hex('#4a2420'), grip: hex('#7a2114'), gripDark: hex('#2c0a06'), cord: hex('#ff8a2a'), length: 50, width: 2.1, guard: 4.9, collar: 3, gem: '#ffd84a', trail: '255,150,60', glow: '255,110,30', glowSize: 9, flame: true },
  tigerSword: { steel: ['#5c6470', '#e6ebf0', '#ffffff', '#ffffff'], brass: hex('#3a3b48'), grip: hex('#e9e6da'), gripDark: hex('#6c6a66'), cord: hex('#7fdcff'), length: 50, width: 2.1, guard: 5, collar: 3, stripe: '#1c1d28', gem: '#6fe8ff', trail: '170,235,255', glow: '140,210,255', glowSize: 10 },
};
const T = Array.from({ length: 21 }, (_, i) => i / 20);
/** 손잡이와 칼끝을 이은 줄에서 날이 가장 멀리 벗어난 만큼(칸의 1px 단위) */
const sag = (look) => Math.max(...T.map((t) => Math.abs(bowOf(look, t) - bowOf(look, 1) * t)));

it('칼은 일곱 자루이고, 저마다 정해진 모양으로 그린다', () => {
  expect(Object.fromEntries(Object.entries(SWORDS).map(([n, look]) => [n, shapeOf(look)]))).toEqual({
    swordsman: 'hwando', rareSword: 'longSword', heroSword: 'longSword', legendSword: 'longSword', flameSword: 'longSword', tigerSword: 'longSword', chiljido: 'sevenBlades',
  });
});
it('기본 검은 가늘고 칼등 쪽으로 완만하게 휜 환도다', () => {
  const iron = SWORDS.swordsman;
  expect(iron).toMatchObject({ curve: 6, width: 1.35, length: 50, steel: ['#2c3440', '#8b97a6', '#eef3f8', '#ffffff'], brass: hex('#86683a'), grip: hex('#1d2440'), cord: hex('#a8262a') });
  expect(sag(iron)).toBeCloseTo(1.5, 2);
  expect(bowOf(iron, 1)).toBeCloseTo(3.9, 5); // 칼끝은 칼등 쪽에 있다
  for (const t of T.slice(1, -1)) expect(bowOf(iron, t)).toBeLessThan(bowOf(iron, 1) * t); // 한 번만 휜다. 물결치지 않는다
  for (const name of Object.keys(GRADED)) expect(iron.width, name).toBeLessThan(SWORDS[name].width);
});
it.each(Object.keys(GRADED))('%s는 곧은 장검이고 승인된 색과 장식 그대로다', (name) => {
  expect(SWORDS[name]).toEqual(GRADED[name]);
  expect(SWORDS[name]).not.toHaveProperty('curve');
  expect(sag(SWORDS[name])).toBe(0);
});
it('칠지도는 원화를 입히며 길이와 너비, 빛이 그대로다', () => {
  expect(SWORDS.chiljido).toMatchObject({ art: true, span: 49.5, length: 43, wide: 1.7, trail: '70,190,235', glow: '40,205,200', glowSize: 9 });
  expect(SWORDS.chiljido).not.toHaveProperty('curve');
});
