/** 그림 파일과 그 안의 배우들 */
const RIGS = {
  archer: ['archer', 'rareBow', 'heroBow', 'legendBow', 'flameBow', 'tigerBow'],
  hero: ['swordsmanNew', 'rareHwando', 'heroHwando', 'legendHwando', 'flameHwando', 'tigerHwando'],
  heroArcher: ['archerNew'],
  swordsman: ['swordsman', 'rareSword', 'heroSword', 'legendSword', 'flameSword', 'tigerSword'],
  beasts: ['rabbit', 'boar', 'tigerling'],
  folk: ['bandit'],
  ghosts: ['wraith'],
  dhole: ['rat', 'pig', 'goat', 'blackGoat', 'dhole', 'ram', 'horse', 'bull', 'madBeast', 'bullKing', 'fox', 'wildcat', 'lynx', 'leopard', 'leopardLord', 'wolf', 'panther', 'bear', 'whiteTiger', 'alphaWolf', 'sangun', 'gumiho', 'elderFox', 'fiend'],
  bird: ['hen', 'fightingCock', 'eagle', 'eagleKing'],
  imugi: ['imugi'],
  wraith: ['eggGhost', 'maidenGhost', 'shade', 'tigerSlave', 'geuseundae', 'darkling', 'specter', 'reaper', 'wraithElder', 'wraithLord'],
  dokkaebi: [
    'dokkaebi', 'thief', 'banditArcher', 'thiefAssassin', 'campGuard', 'banditChief', 'banditKing', 'wakoSoldier', 'wakoArcher', 'ninja', 'armedAssassin', 'wakoMonk', 'samurai', 'wakoCaptain', 'wakoWarlord',
    'nightThief', 'tombGuard', 'mountainGhost', 'demon', 'dueoksini', 'dokkaebiKing', 'rakshasa', 'guardian', 'miasmaGhost', 'rakshasaKing', 'ruinGuardian',
  ],
  centipede: ['centipede'],
};
const ACTORS = Object.fromEntries(Object.entries(RIGS).flatMap(([file, names]) => names.map((n) => [n, `./${file}.js`])));
const url = (canvas, type = 'image/webp', q = 0.9) => canvas.toDataURL(type, q);
window.art = {
  async sheet(name, layer, dirs, slots, cols, type) {
    const { renderSheet } = await import('./paint.js');
    const mod = await import(/* @vite-ignore */ ACTORS[name]);
    return url(renderSheet(mod[name], layer, dirs, slots, cols), type);
  },
  /** 한 칸을 줄이지 않은 크기(480px)로 그린다. 시제품을 크게 살필 때 쓴다 */
  async frame(name, dir, slot) {
    const { renderFrame } = await import('./paint.js');
    const mod = await import(/* @vite-ignore */ ACTORS[name]), actor = mod[name];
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
