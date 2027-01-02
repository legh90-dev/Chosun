import { hex } from './heroKit.js';

/**
 * 검객의 칼 일곱 자루의 생김새. 그리는 법은 swordsman.js에 있다. 무기마다 승인된 디자인이므로 바꾸면 tests/unit/swords.test.mjs도 사용자 승인을 받고 함께 고친다.
 *   기본 검: 가늘고 칼등 쪽으로 휜 외날 환도
 *   등급 검 다섯: 곧은 양날 장검. 등급이 올라도 모양은 같고 쇠의 색, 장식, 기운만 달라진다
 *   칠지도: 공식 원화를 그대로 입힌다
 * 손은 코등이 바로 밑을 쥐고, 남는 자루는 왼손의 자리다. length는 손에서 칼끝까지, curve는 휨(없으면 곧다).
 * steel은 장검이면 날의 [테두리, 그늘진 면, 밝은 면, 가운데 등마루], 환도면 [칼등의 선, 칼등 쪽 면, 날 쪽 면, 날의 선]
 */
const IRON = { steel: ['#39424f', '#7f8b9b', '#eef3f8', '#ffffff'], brass: hex('#c9a052'), grip: hex('#2b3a72'), gripDark: hex('#121a38'), cord: hex('#2f4a9c'), length: 50, width: 1.75, trail: '196,214,255' };
const LOOKS = {
  swordsman: { curve: 6, width: 1.35, steel: ['#2c3440', '#8b97a6', '#eef3f8', '#ffffff'], brass: hex('#86683a'), grip: hex('#1d2440'), cord: hex('#a8262a') },
  // 기운의 색은 지금 게임의 다섯 등급과 같다
  rareSword: { steel: ['#1f4568', '#5d9ccc', '#e6f7ff', '#ffffff'], brass: hex('#c9d6e2'), grip: hex('#24446c'), gripDark: hex('#10203a'), cord: hex('#3f8fd8'), length: 50, width: 1.85, trail: '130,200,255', glow: '90,170,255', glowSize: 5 },
  heroSword: { steel: ['#3d2263', '#8f63c8', '#f4e6ff', '#ffffff'], brass: hex('#e0b250'), grip: hex('#40206a'), gripDark: hex('#1d0d36'), cord: hex('#a24ae0'), length: 50, width: 2, guard: 4.8, collar: 3, gem: '#e58aff', trail: '205,140,255', glow: '180,90,255', glowSize: 8 },
  legendSword: { steel: ['#8a5f1c', '#e2bc5c', '#fffbe4', '#ffffff'], brass: hex('#ffe08a'), grip: hex('#1f6a56'), gripDark: hex('#0d3128'), cord: hex('#2fae86'), length: 50, width: 2.1, guard: 5.2, collar: 4, inlay: '#1f7a60', gem: '#58f0b8', trail: '255,220,120', glow: '255,200,80', glowSize: 10 },
  flameSword: { steel: ['#5a120c', '#d8482a', '#ffe6a0', '#fff6d8'], brass: hex('#4a2420'), grip: hex('#7a2114'), gripDark: hex('#2c0a06'), cord: hex('#ff8a2a'), length: 50, width: 2.1, guard: 4.9, collar: 3, gem: '#ffd84a', trail: '255,150,60', glow: '255,110,30', glowSize: 9, flame: true },
  tigerSword: { steel: ['#5c6470', '#e6ebf0', '#ffffff', '#ffffff'], brass: hex('#3a3b48'), grip: hex('#e9e6da'), gripDark: hex('#6c6a66'), cord: hex('#7fdcff'), length: 50, width: 2.1, guard: 5, collar: 3, stripe: '#1c1d28', gem: '#6fe8ff', trail: '170,235,255', glow: '140,210,255', glowSize: 10 },
  // 신화. span은 칼 전체의 길이(칸의 1px), wide는 작은 화면에서도 가지가 보이도록 옆으로만 넓힌 배율
  chiljido: { art: true, span: 49.5, length: 43, wide: 1.7, trail: '70,190,235', glow: '40,205,200', glowSize: 9 },
};
export const SWORDS = Object.fromEntries(Object.entries(LOOKS).map(([name, look]) => [name, { ...IRON, ...look }]));
/** 어느 그림으로 그리는지 */
export const shapeOf = (look) => (look.art ? 'sevenBlades' : look.curve ? 'hwando' : 'longSword');
/** 날이 곧은 줄에서 칼등 쪽으로 벗어난 정도. t는 코등이 0, 칼끝 1 */
export const bowOf = (look, t) => (look.curve ?? 0) * (t * t - t * 0.35);
