/**
 * art/의 원본 그림을 게임이 쓰는 아틀라스로 묶는다. playwright와 Chromium이 필요하다.
 *   node tools/art/pack.mjs
 * 투명한 여백을 잘라 public/assets/에 이미지를, src/assets/atlas.json에 위치표를 만든다.
 */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const FRAME = 160;
/** 주인공과 그 무기의 칸 */
const HERO = 240;
const COLUMNS = 16;
const OUT = 'public/assets';

const dataUrl = (path) => `data:image/webp;base64,${readFileSync(path).toString('base64')}`;
const inDir = (dir, skip = () => false) =>
  readdirSync(`art/${dir}`).filter((f) => f.endsWith('.webp') && !skip(f)).map((f) => ({ name: f.slice(0, -5), src: dataUrl(`art/${dir}/${f}`) }));

const sheetsIn = (dir, keep) => readdirSync(`art/${dir}`).filter((f) => f.endsWith('.webp') && keep(f)).map((f) => {
  const name = f.slice(0, -5);
  return { file: name, images: [], sheets: [{ name, src: dataUrl(`art/${dir}/${f}`) }] };
});

const isArt = (f) => /^(blade|bow)/.test(f);
/** 자주 함께 그려지는 것끼리 한 장에 묶어 텍스처 전환을 줄인다. */
const PAGES = [
  { file: 'world', images: [...inDir('environment'), ...inDir('effects', isArt)], sheets: [] },
  // 무공의 단계마다 겹치는 그림. 위의 한 장이 꽉 차서 따로 둔다
  { file: 'arts', images: inDir('effects', (f) => !isArt(f)), sheets: [] },
  { file: 'ui', images: inDir('ui'), sheets: [] },
  // 마을의 집과, 작은 물건과 주민. 마을에 있을 때만 불러온다
  { file: 'town', images: inDir('town'), sheets: [] },
  { file: 'townsfolk', images: inDir('townsfolk'), sheets: [] },
  { file: 'hanyang', images: inDir('hanyang'), sheets: [] },
  { file: 'hanyangfolk', images: inDir('hanyangfolk'), sheets: [] },
  { file: 'dosung', images: inDir('dosung'), sheets: [] },
  { file: 'gwana', images: inDir('gwana'), sheets: [] },
  // 주인공은 칸이 촘촘해(240px) 몸과 기본 무기를 한 장씩 나눈다. 검객은 옷자락이 넓어 꽉 차므로 보이지 않을 만큼 옅은 가장자리(faint)까지 잘라 낸다
  ...[['archer', 'archer_body'], ['hornBow', 'archer_bow'], ['swordsman', 'swordsman_body'], ['ironSword', 'swordsman_sword']].map(([name, file]) => ({ file: name, images: [], sheets: [{ name, src: dataUrl(`art/characters/${file}.webp`) }], ...(name === 'swordsman' && { faint: 24, tall: 2560 }) })),
  // 움직이며 공격할 때 겹치는 윗몸과 다리
  ...['archer', 'swordsman'].map((n) => ({ file: `${n}_parts`, images: [], sheets: ['Legs', 'Upper'].map((p) => ({ name: n + p, src: dataUrl(`art/characters/${n}_${p.toLowerCase()}.webp`) })) })),
  // 몬스터와 희귀 무기는 쓰일 때만 불러오도록 한 장씩 따로 둔다
  ...sheetsIn('monsters', () => true), ...sheetsIn('characters', (f) => !/^(archer|swordsman)_/.test(f)),
];

/** 브라우저 안에서 실행된다. */
async function packPage({ images, sheets, faint, tall, FRAME, HERO, COLUMNS }) {
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const items = [];
  const seen = new Map();

  const add = (name, source, sx, sy, w, h, extrude = 0) => {
    const c = canvas(w, h);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(source, sx, sy, w, h, 0, 0, w, h);
    const { data } = g.getImageData(0, 0, w, h);
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    if (extrude) [x0, y0, x1, y1] = [0, 0, w, h];
    else {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] < faint) continue;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
        }
      }
    }
    if (x1 <= x0) [x0, y0, x1, y1] = [0, 0, 1, 1];
    const id = `${x0},${y0},${x1},${y1},${c.toDataURL()}`;
    if (seen.has(id)) { items.push({ name, same: seen.get(id), W: w, H: h }); return; }
    const item = { name, c, x0, y0, w: x1 - x0, h: y1 - y0, W: w, H: h, extrude };
    seen.set(id, item);
    items.push(item);
  };

  for (const { name, src } of images) {
    const img = await load(src);
    if (name !== 'vignette') { add(name, img, 0, 0, img.width, img.height); continue; }
    // 화면 가장자리 어둡게 하기: 비어 있는 가운데는 그리지 않도록 네 띠로 나눈다.
    const [w, h] = [256, 144];
    const s = canvas(w, h);
    s.getContext('2d').drawImage(img, 0, 0, w, h);
    const [bx, by] = [Math.round(w * 0.1875), Math.round(h * 0.1875)];
    add('vignetteTop', s, 0, 0, w, by, 1);
    add('vignetteBottom', s, 0, h - by, w, by, 1);
    add('vignetteLeft', s, 0, by, bx, h - by * 2, 1);
    add('vignetteRight', s, w - bx, by, bx, h - by * 2, 1);
  }
  if (images.some((i) => i.name === 'vignette')) {
    // 막대와 점을 도형 대신 이미지로 그리기 위한 흰색 조각
    const white = canvas(4, 4);
    const g = white.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 4, 4);
    add('white', white, 0, 0, 4, 4, 1);
    const dot = canvas(24, 24);
    const d = dot.getContext('2d');
    d.fillStyle = '#fff';
    d.beginPath();
    d.arc(12, 12, 11, 0, 7);
    d.fill();
    add('dot', dot, 0, 0, 24, 24);
  }
  for (const { name, src } of sheets) {
    const img = await load(src);
    // 여덟 방향은 256칸, 좌우를 뒤집어 쓰는 다섯 방향은 160칸, 다리는 64칸, 윗몸은 96칸이다
    const F = img.width / COLUMNS, count = (img.height / F) * COLUMNS;
    if (![FRAME, HERO].includes(F) || ![256, 160, 64, 96].includes(count)) throw new Error(`${name}: 시트 크기가 ${img.width}x${img.height}이다`);
    for (let i = 0; i < count; i++) add(`${name}/${i}`, img, (i % COLUMNS) * F, Math.floor(i / COLUMNS) * F, F, F);
  }

  // 높이 순으로 줄을 채우되, 가장 작은 면적이 되는 폭을 고른다.
  const own = items.filter((i) => i.c).sort((a, b) => b.h - a.h || b.w - a.w);
  const place = (width, commit) => {
    let [x, y, row] = [0, 0, 0];
    for (const i of own) {
      const pad = 2 + i.extrude * 2;
      if (x + i.w + pad > width) { x = 0; y += row; row = 0; }
      if (commit) { i.x = x + 1 + i.extrude; i.y = y + 1 + i.extrude; }
      x += i.w + pad;
      row = Math.max(row, i.h + pad);
    }
    return y + row;
  };
  let best = null;
  for (let width = 1024; width <= 2048; width += 64) {
    if (own.some((i) => i.w + 4 > width)) continue;
    const height = place(width, false);
    if (height <= 2048 && (!best || width * height < best.width * best.height)) best = { width, height };
  }
  if (best) place(best.width, true);
  else {
    // 줄 끝의 빈자리까지 채워야 들어가는 것만 이렇게 한다. 다른 장의 배치는 바뀌지 않는다
    // 남은 빈 사각형을 모두 기억해 두고 가장 꼭 맞는 곳에 넣는다. 넣는 차례와 고르는 법을 바꿔 가며 들어가는 첫 배치를 쓴다
    const size = (i) => [i.w + 2 + i.extrude * 2, i.h + 2 + i.extrude * 2];
    const orders = [(a, b) => b.h - a.h || b.w - a.w, (a, b) => b.w * b.h - a.w * a.h, (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h, (a, b) => b.w + b.h - a.w - a.h];
    const fits = [(f, w, h) => [Math.min(f[2] - w, f[3] - h), Math.max(f[2] - w, f[3] - h)], (f, w, h) => [f[1] + h, f[0]], (f, w, h) => [f[2] * f[3] - w * h, Math.min(f[2] - w, f[3] - h)]];
    const tryPack = (order, fit, H) => {
      let free = [[0, 0, 2048, H]]; const put = [];
      for (const i of [...own].sort(order)) {
        const [w, h] = size(i); let at, score = [Infinity, Infinity];
        for (const f of free) if (f[2] >= w && f[3] >= h) { const s = fit(f, w, h); if (s[0] < score[0] || (s[0] === score[0] && s[1] < score[1])) [at, score] = [f, s]; }
        if (!at) return null;
        const [x, y] = at, next = []; put.push([i, x, y]);
        for (const f of free) {
          if (x >= f[0] + f[2] || x + w <= f[0] || y >= f[1] + f[3] || y + h <= f[1]) { next.push(f); continue; }
          if (x > f[0]) next.push([f[0], f[1], x - f[0], f[3]]);
          if (x + w < f[0] + f[2]) next.push([x + w, f[1], f[0] + f[2] - x - w, f[3]]);
          if (y > f[1]) next.push([f[0], f[1], f[2], y - f[1]]);
          if (y + h < f[1] + f[3]) next.push([f[0], y + h, f[2], f[1] + f[3] - y - h]);
        }
        free = next.filter((a, n) => !next.some((b, m) => m !== n && a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3] && (m < n || a.some((v, k) => v !== b[k]))));
      }
      return put;
    };
    let put = null;
    for (const o of orders) for (const f of fits) put ??= tryPack(o, f, 2048);
    // 꽉 차서 안 들어가면 넣는 차례를 조금씩 흔들어 본다. 늘 같은 결과가 나오도록 난수의 씨를 정해 둔다
    let seed = 1, tries = 0; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    // 그래도 안 들어가면, 높이를 늘려도 된다고 적은 장(tall)만 64px씩 늘려 가며 찾는다
    for (let H = 2048; !put && H <= tall; H += 64) for (tries = 0; !put && tries < 400 / (1 + (H - 2048) / 16); tries++) {
      const k = 2 + (tries % 5) * 4, key = new Map(own.map((i) => [i, (tries % 2 ? i.h : Math.max(i.w, i.h)) + i.w * 0.01 + rnd() * k]));
      put = tryPack((a, b) => key.get(b) - key.get(a), fits[tries % 3], H);
    }
    const area = own.reduce((s, i) => s + size(i)[0] * size(i)[1], 0), bottom = put ? Math.max(...put.map(([i, , y]) => y + size(i)[1])) : Infinity;
    for (const [i, x, y] of put ?? []) { i.x = x + 1 + i.extrude; i.y = y + 1 + i.extrude; }
    if (bottom > tall) throw new Error(`2048x${tall} 안에 들어가지 않는다(채움 ${Math.round(area / 2048 / 20.48)}%)`);
    best = { width: 2048, height: bottom };
  }
  const out = canvas(best.width, best.height);
  const g = out.getContext('2d');
  for (const i of own) {
    if (i.extrude) g.drawImage(i.c, i.x0, i.y0, i.w, i.h, i.x - 1, i.y - 1, i.w + 2, i.h + 2);
    g.clearRect(i.x, i.y, i.w, i.h);
    g.drawImage(i.c, i.x0, i.y0, i.w, i.h, i.x, i.y, i.w, i.h);
  }
  const frames = {};
  for (const i of items) {
    const s = i.same ?? i;
    frames[i.name] = [s.x, s.y, s.w, s.h, s.x0, s.y0, i.W, i.H];
  }
  return { image: out.toDataURL('image/webp', 0.92), frames, width: best.width, height: best.height, cell: items[0].W };
}

/** 사냥터 바깥만 담긴 조각은 배경색(#090f0d)과 거의 같으므로 파일로 두지 않는다. */
async function isPlain(src) {
  const i = new Image();
  i.src = src;
  await i.decode();
  const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height });
  const g = c.getContext('2d');
  g.drawImage(i, 0, 0);
  const { data } = g.getImageData(0, 0, i.width, i.height);
  for (let p = 0; p < data.length; p++) if (Math.abs(data[p] - [9, 15, 13, 255][p % 4]) > 6) return false;
  return true;
}

const browser = await chromium.launch();
try {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(`${OUT}/ground`, { recursive: true });
  const atlas = { pages: {}, sheets: {}, ground: {} };
  const queue = [...PAGES];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await browser.newPage();
    while (queue.length) {
      const p = queue.shift();
      record(atlas, p, await page.evaluate(packPage, { images: p.images, sheets: p.sheets, faint: p.faint ?? 3, tall: p.tall ?? 2048, FRAME, HERO, COLUMNS }));
    }
  }));
  const page = await browser.newPage();
  for (const zone of readdirSync('art/ground')) {
    mkdirSync(`${OUT}/ground/${zone}`, { recursive: true });
    atlas.ground[zone] = [];
    for (const f of readdirSync(`art/ground/${zone}`).sort()) {
      if (await page.evaluate(isPlain, dataUrl(`art/ground/${zone}/${f}`))) continue;
      copyFileSync(`art/ground/${zone}/${f}`, `${OUT}/ground/${zone}/${f}`);
      atlas.ground[zone].push(f.slice(0, -5));
    }
    console.log(`지면 ${zone}  ${atlas.ground[zone].length}조각`);
  }
  for (const f of readdirSync('art').filter((n) => /^town-map.*\.webp$/.test(n))) copyFileSync(`art/${f}`, `${OUT}/${f}`);
  // 팔도 지도와 고장의 풍경. 지도를 펼 때만 받는다
  for (const f of readdirSync('art/world')) copyFileSync(`art/world/${f}`, `${OUT}/world-${f}`);
  // 그리는 순서와 상관없이 늘 같은 파일이 나오게 이름순으로 적는다
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  writeFileSync('src/assets/atlas.json', JSON.stringify({ pages: sorted(atlas.pages), sheets: sorted(atlas.sheets), ground: atlas.ground }));
} finally {
  await browser.close();
}

function record(atlas, { file, sheets }, { image, frames, width, height, cell }) {
  const buf = Buffer.from(image.split(',')[1], 'base64');
  writeFileSync(`${OUT}/${file}.webp`, buf);
  console.log(`${file}  ${width}x${height}  ${(buf.length / 1024) | 0}KB  ${((width * height * 4) / 1048576).toFixed(1)}MB`);
  atlas.pages[file] = {};
  for (const [name, frame] of Object.entries(frames)) if (!name.includes('/')) atlas.pages[file][name] = frame;
  // 시트의 칸은 크기가 모두 같으므로 [x, y, 폭, 높이, 잘린 왼쪽, 잘린 위]를 순서대로 이어 적는다
  for (const { name } of sheets) atlas.sheets[name] = { page: file, ...(cell === FRAME ? {} : { cell }), frames: Array.from({ length: Object.keys(frames).filter((k) => k.startsWith(`${name}/`)).length }, (_, i) => frames[`${name}/${i}`].slice(0, 6)).flat() };
}
