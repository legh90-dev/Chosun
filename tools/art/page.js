/** 그림 파일과 그 안의 배우들 */
const RIGS = {
  archer: ['archer', 'rareBow', 'heroBow', 'legendBow', 'flameBow', 'tigerBow'],
  dhole: ['dhole', 'boar', 'fiend', 'tigerling', 'madBeast', 'sangun'],
  wraith: ['wraith', 'shade', 'specter', 'wraithElder', 'wraithLord'],
  dokkaebi: ['dokkaebi', 'bandit', 'banditChief', 'mountainGhost', 'demon', 'rakshasa', 'guardian', 'miasmaGhost', 'rakshasaKing', 'ruinGuardian'],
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
  /** arg는 지면을 그릴 사냥터 */
  async images(group, arg) {
    const mod = await import(/* @vite-ignore */ `./${group}.js`);
    const out = {};
    for (const [name, c] of Object.entries(await mod.build(arg))) out[name] = url(c, 'image/webp', c.quality ?? 0.92);
    return out;
  },
};
window.ready = true;
