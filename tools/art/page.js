/** 그림 파일과 그 안의 배우들 */
const RIGS = {
  archer: ['archer', 'rareBow', 'heroBow', 'legendBow', 'flameBow', 'tigerBow', 'taejoBow'],
  swordsman: ['swordsman', 'rareSword', 'heroSword', 'legendSword', 'flameSword', 'tigerSword', 'chiljido'],
  beasts: ['rabbit', 'boar', 'tigerling', 'madBeast'],
  folk: ['bandit'],
  ghosts: ['wraith', 'eggGhost', 'maidenGhost', 'shade', 'tigerSlave', 'geuseundae', 'darkling', 'specter', 'reaper', 'wraithElder', 'wraithLord'],
  wild: ['rat', 'pig', 'goat', 'blackGoat', 'dhole', 'ram', 'horse', 'bull', 'bullKing', 'fox', 'wildcat', 'lynx', 'leopard', 'leopardLord', 'wolf', 'panther', 'bear', 'whiteTiger', 'alphaWolf', 'sangun', 'gumiho', 'elderFox', 'fiend'],
  scaled: ['hen', 'fightingCock', 'eagle', 'eagleKing', 'imugi', 'centipede'],
  brute: [
    'dokkaebi', 'thief', 'banditArcher', 'thiefAssassin', 'campGuard', 'banditChief', 'banditKing', 'wakoSoldier', 'wakoArcher', 'ninja', 'armedAssassin', 'wakoMonk', 'samurai', 'wakoCaptain', 'wakoWarlord',
    'nightThief', 'tombGuard', 'mountainGhost', 'demon', 'dueoksini', 'dokkaebiKing', 'rakshasa', 'guardian', 'miasmaGhost', 'rakshasaKing', 'ruinGuardian',
  ],
};
const ACTORS = Object.fromEntries(Object.entries(RIGS).flatMap(([file, names]) => names.map((n) => [n, `./${file}.js`])));
/** 새로 그린 몸을 전과 같은 몸집으로 맞추는 배율. 게임 안의 크기와 판정이 달라 보이지 않게 한다 */
const SIZE = {
  dokkaebi: 1.06, thief: 1.06, banditArcher: 1.08, thiefAssassin: 1.07, campGuard: 1.08, banditChief: 1.08, banditKing: 1.08, wakoSoldier: 1.05,
  wakoArcher: 1.06, ninja: 1.07, armedAssassin: 1.06, wakoMonk: 1.08, samurai: 1.08, wakoCaptain: 1.08, wakoWarlord: 1.08, nightThief: 1.03,
  tombGuard: 1.06, demon: 1.07, dueoksini: 1.08, dokkaebiKing: 1.06, rakshasa: 1.08, guardian: 1.06, miasmaGhost: 1.08, rakshasaKing: 1.08,
  ruinGuardian: 1.06, rat: 1.2, pig: 1.19, goat: 1.2, blackGoat: 1.13, dhole: 1.13, ram: 1.27, horse: 1.17, bull: 1.24, bullKing: 1.13, fox: 1.17,
  wildcat: 1.19, lynx: 1.22, leopard: 1.2, leopardLord: 1.09, wolf: 1.11, panther: 1.2, bear: 1.03, whiteTiger: 1.11, alphaWolf: 1.03, sangun: 1.08,
  gumiho: 1.08, elderFox: 1.07, fiend: 1.14, eagle: 0.9, eagleKing: 0.92, centipede: 0.96,
};
const sized = (name, actor) => (SIZE[name] ? { ...actor, scale: (actor.scale ?? 1) * SIZE[name] } : actor);
const url = (canvas, type = 'image/webp', q = 0.9) => canvas.toDataURL(type, q);
window.art = {
  async sheet(name, layer, dirs, slots, cols, type) {
    const { renderSheet } = await import('./paint.js');
    const mod = await import(/* @vite-ignore */ ACTORS[name]);
    return url(renderSheet(sized(name, mod[name]), layer, dirs, slots, cols), type);
  },
  /** 한 칸을 줄이지 않은 크기(480px)로 그린다. 주인공을 크게 살필 때 쓴다 */
  async frame(name, dir, slot) {
    const { renderFrame } = await import('./paint.js');
    const mod = await import(/* @vite-ignore */ ACTORS[name]), actor = sized(name, mod[name]);
    const out = renderFrame(actor, dir, slot, 'body');
    if (actor.gear) out.getContext('2d').setTransform(1, 0, 0, 1, 0, 0), out.getContext('2d').drawImage(renderFrame(actor, dir, slot, 'gear'), 0, 0);
    return url(out, 'image/png');
  },
  /** arg는 지면을 그릴 사냥터 */
  async images(group, arg) {
    const mod = await import(/* @vite-ignore */ `./${group}.js`);
    const out = {};
    for (const [name, c] of Object.entries(await mod.build(arg))) out[name] = url(c, 'image/webp', c.quality ?? 0.92);
    return out;
  },
};
window.ready = true;
