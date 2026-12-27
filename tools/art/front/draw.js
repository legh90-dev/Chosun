import { spot } from './brush.js';
import { WIDTH, figure } from './figures.js';
import { logo } from './logo.js';
import { corners, finish, night } from './night.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function yard(dusk) {
  const [c, g] = canvas(1600, 900);
  night(g, { w: 1600, h: 900, moon: dusk ? [560, 300, 40] : [1060, 130, 58], gate: [800, 610, 0.72], dusk, seed: dusk ? 31 : 14, court: true });
  corners(g, 1600, 900, dusk ? 9 : 5, 15); finish(g, 1600, 900);
  return c;
}
const ART = {
  /** 로그인과 가입의 배경 */
  hanyang() {
    const [c, g] = canvas(1920, 1080);
    night(g, { w: 1920, h: 1080, moon: [1370, 210, 84], gate: [960, 930, 1.05] });
    corners(g, 1920, 1080); finish(g, 1920, 1080);
    return c;
  },
  /** 캐릭터 선택에서 직업마다 까는 배경 */
  swordsmanYard() { return yard(false); },
  archerYard() { return yard(true); },
  logo() { const [c, g] = canvas(1000, 420); logo(g); return c; },
  /** 주소를 공유할 때 보이는 그림 */
  og() {
    const [c, g] = canvas(1200, 630);
    night(g, { w: 1200, h: 630, moon: [452, 262, 30], gate: [890, 612, 0.46], dusk: true, seed: 18 });
    corners(g, 1200, 630, 6, 11);
    // 성 밖 언덕에 선 검객. 노을을 등져 어둡게 보인다
    const [m, k] = canvas(WIDTH, 1300); figure(k, 'swordsman');
    k.globalCompositeOperation = 'source-atop'; k.fillStyle = 'rgba(16,10,30,.5)'; k.fillRect(0, 0, WIDTH, 1300);
    spot(g, 'M-20 640V520Q60 494 170 500Q280 498 350 540Q430 580 470 640Z', '#0c0a16'); spot(g, 'M-20 526Q60 494 170 500Q280 498 350 540L340 548Q250 512 160 512Q60 510 -20 540Z', '#a85a4a', { alpha: 0.5, blur: 3 });
    g.drawImage(m, 0, 24, 380, 494);
    finish(g, 1200, 630, 0.5, 0);
    const [l, lg] = canvas(1000, 420); logo(lg);
    g.drawImage(l, 408, 8, 760, 319);
    g.font = '37px Title'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 12; g.lineWidth = 6; g.strokeStyle = 'rgba(10,8,20,.75)'; g.strokeText('조선의 무림, 새로운 협객의 시대', 788, 338); g.fillStyle = '#fff3d8'; g.fillText('조선의 무림, 새로운 협객의 시대', 788, 338);
    return c;
  },
  swordsman() { const [c, g] = canvas(WIDTH, 1300); figure(g, 'swordsman'); return c; },
  archer() { const [c, g] = canvas(WIDTH, 1300); figure(g, 'archer'); return c; },
};
export const names = Object.keys(ART);
export async function make(name, type = 'image/webp', quality = 0.82) {
  await Promise.all([...document.fonts].map((f) => f.load()));
  return ART[name]().toDataURL(type, quality);
}
