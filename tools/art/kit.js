/** 이펙트와 UI가 함께 쓰는 도우미: 크기는 manifest에서 읽고 1.5배 해상도로 그린다 */
export function render(assets, draw) {
  const RES = 1.5, SS = 2, out = {};
  for (const [key, a] of Object.entries(assets)) {
    if (!draw[key]) continue; // 흰색 조각과 가장자리 띠는 pack.mjs가 만든다
    const big = Object.assign(document.createElement('canvas'), { width: a.width * RES * SS, height: a.height * RES * SS }), g = big.getContext('2d');
    g.setTransform(RES * SS, 0, 0, RES * SS, (a.width / 2) * RES * SS, (a.height / 2) * RES * SS);
    draw[key](g, a.width, a.height);
    const c = Object.assign(document.createElement('canvas'), { width: a.width * RES, height: a.height * RES }), h = c.getContext('2d');
    h.imageSmoothingQuality = 'high'; h.drawImage(big, 0, 0, c.width, c.height);
    out[key] = c;
  }
  return out;
}
export function grad(g, stops, x0, y0, x1, y1, r) {
  const q = r === undefined ? g.createLinearGradient(x0, y0, x1, y1) : g.createRadialGradient(x0, y0, x1, x0, y0, r);
  stops.forEach(([t, c]) => q.addColorStop(t, c));
  return q;
}
