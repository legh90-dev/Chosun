import { FOOT, SS, max } from './paint.js';
import { renderOrganic } from './organic.js';

/**
 * 한 칸씩 새로 그린 검객(시험본). 몸은 그림 그대로 쓰고, 무기는 칸마다 잰 손과 칼끝의 자리(blade.json)에 지금의 무기를 얹는다.
 * 방향마다 한 장: 위의 두 줄은 32칸, 셋째 줄은 공격하는 윗몸 12칸, 넷째 줄은 달리는 다리 8칸.
 */
const DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'], S = 480, REACH = 142, FROM = { idle: 0, walk: 4, attack: 12, skill: 18, hit: 24, death: 26 };
const open = async (n) => { const i = new Image(); i.src = `/art/characters/muse/${n}.webp`; await i.decode(); return i; };
const sheets = await Promise.all(DIRS.map(open)), covers = await Promise.all(DIRS.map((d) => open(`${d}_cover`)));
const marks = await (await fetch('/art/characters/muse/blade.json')).json();
const cut = (img, n) => { const c = Object.assign(document.createElement('canvas'), { width: S, height: S }); c.getContext('2d').drawImage(img, -(n % 16) * S, -((n / 16) | 0) * S); return c; };
/** 화면에 누운 길이로 칼의 방향을 되짚는다. 짧게 보일수록 보는 쪽으로 선 칼이다 */
const aim = ({ hand, tip }) => { let [x, y] = [(tip[0] - hand[0]) / REACH, (tip[1] - hand[1]) / REACH]; const l = Math.hypot(x, y); if (l > 0.995) { x *= 0.995 / l; y *= 0.995 / l; } return [x, y, Math.sqrt(max(0, 1 - x * x - y * y))]; };

export function drawn(poseFor, weapon) {
  return (actor, dir, info, layer) => {
    if (layer === 'legs') return { canvas: cut(sheets[dir], 48 + info.i), body: { lights: [] } };
    const slot = FROM[info.name] + info.i;
    if (layer !== 'gear') return { canvas: cut(sheets[dir], layer === 'upper' ? 32 + slot - 12 : slot), body: { lights: [] } };
    const at = marks[DIRS[dir]], now = at[slot], p = poseFor({ ...info, dir }), k = SS * 0.95, cover = cut(covers[dir], slot);
    const back = (body, [x, y, z]) => [0, 1, 2].map((i) => body.view[0][i] * x + body.view[1][i] * y + body.view[2][i] * z);
    const trail = p.trail && aim(at[slot - 1]);
    const shot = renderOrganic({ gear: true, scale: 0.95, line: actor.line, pose(body) { body.part = 'gear'; weapon(body, { ...p, blade: back(body, aim(now)), trail: trail && back(body, trail) }, back(body, [(now.hand[0] - FOOT[0] * SS) / k, (now.hand[1] - FOOT[1] * SS) / k, 0]), info.i, info.phase ?? 0); } }, dir, info, 'gear');
    const h = shot.canvas.getContext('2d'); h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'destination-out'; h.drawImage(cover, 0, 0); h.globalCompositeOperation = 'source-over';
    const { lights } = shot.body;
    shot.body.lights = [(g) => {
      const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), q = c.getContext('2d'); q.setTransform(g.getTransform()); for (const l of lights) l(q);
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(cover, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
    }];
    return shot;
  };
}
