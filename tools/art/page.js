const ACTORS = { archer: './archer.js', dhole: './dhole.js', wraith: './wraith.js', dokkaebi: './dokkaebi.js' };
const url = (canvas, type = 'image/webp', q = 0.9) => canvas.toDataURL(type, q);
window.art = {
  async sheet(name, layer, dirs, slots, cols, type) {
    const { renderSheet } = await import('./paint.js');
    const mod = await import(/* @vite-ignore */ ACTORS[name]);
    return url(renderSheet(mod[name], layer, dirs, slots, cols), type);
  },
  async images(group) {
    const mod = await import(/* @vite-ignore */ `./${group}.js`);
    const out = {};
    for (const [name, c] of Object.entries(await mod.build())) out[name] = url(c, 'image/webp', c.quality ?? 0.92);
    return out;
  },
};
window.ready = true;
