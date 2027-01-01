/**
 * 소리 후보를 게임에서 실제로 들리는 크기로 뽑는다: node tools/audio/compare.mjs 후보폴더 나갈폴더 [이름에 든 글자] [효과음 음량]
 * 후보 WAV를 게임과 같은 MP3(96 kbps, 44.1 kHz, 모노)로 바꾸고, 게임의 음량 계산과 제한기(src/systems/AudioManager.ts)를 그대로 지나게 한다.
 * 음량은 설정을 건드리지 않았을 때의 효과음 80이다. 나온 파일의 크기를 따로 키우거나 줄이지 않는다. 게임에는 아무것도 넣지 않는다.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const [from, out, only = '', volume] = process.argv.slice(2);
const tmp = mkdtempSync(join(tmpdir(), 'compare-'));
mkdirSync(out, { recursive: true });
const SFX = 'src/assets/audio/sfx';
const files = {};
const game = (id, n) => { files[`${id}_${n}`] ??= readFileSync(`${SFX}/${id}_${n}.mp3`).toString('base64'); return `${id}_${n}`; };
const mine = (name) => {
  if (!files[name]) { const to = join(tmp, `${name}.mp3`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(from, `${name}.wav`), '-ac', '1', '-ar', '44100', '-b:a', '96k', to]); files[name] = readFileSync(to).toString('base64'); }
  return name;
};
/** 초마다 낼 소리: [때, 파일, 소리 번호, 재생 속도] */
const rate = (i) => 1 + ((i * 7919) % 61 - 30) / 1000; // 게임은 ±3% 안에서 무작위다. 견줄 수 있게 늘 같은 차례로 흔든다
const LEVELS = ['A', 'B', 'C'].map((k) => (k === 'A' ? () => game('common-levelup', 1) : () => mine(`levelup-${k}`)));
/** 검객의 사냥 6초. 세 번째 처치와 함께 레벨이 오른다 */
const hunt = (at, level) => Array.from({ length: 9 }, (_, i) => {
  const t = at + 0.2 + i * 0.65;
  return [[t, game('swordsman-slash', (i % 4) + 1), 'swordsman-slash', rate(i)], [t + 0.09, game('monster-hit', (i % 3) + 1), 'monster-hit', rate(i + 3)], ...(i % 3 === 2 ? [[t + 0.1, game('monster-die', ((i / 3) | 0) + 1), 'monster-die', rate(i + 5)], [t + 0.45, game('item-common', 1), 'item-common', 1]] : [])];
}).flat().concat([[at + 1.75, level, 'common-levelup', 1]]);
const volley = (at, pick) => Array.from({ length: 8 }, (_, i) => [[at + i * 0.6, pick(i % 4), 'archer-shoot', rate(i)]]).flat();
const volleyHit = (at, pick) => volley(at, pick).flatMap((e, i) => [e, [e[0] + 0.24, game('archer-hit', (i % 3) + 1), 'archer-hit', rate(i + 2)]]);
const blows = (at, pick) => Array.from({ length: 8 }, (_, i) => [at + i * 0.5, pick(i % 3), 'monster-hit', rate(i)]);
const fight = (at, pick) => Array.from({ length: 8 }, (_, i) => [[at + i * 0.65, game('swordsman-slash', (i % 4) + 1), 'swordsman-slash', rate(i)], [at + i * 0.65 + 0.09, pick(i % 3), 'monster-hit', rate(i + 3)]]).flat();
const shoot = (i) => game('archer-shoot', i + 1), shootNew = (i) => mine(`arrow-${i + 1}`), hit = (i) => game('monster-hit', i + 1), hitNew = (i) => mine(`hit-${i + 1}`);
const SCENES = {
  '레벨업_A_현재적용_관현악': [3, [[0.3, LEVELS[0](), 'common-levelup', 1]]],
  '레벨업_B_중후함': [3, [[0.3, LEVELS[1](), 'common-levelup', 1]]],
  '레벨업_C_화려함': [3, [[0.3, LEVELS[2](), 'common-levelup', 1]]],
  '레벨업_A-B-C_이어듣기': [9, LEVELS.map((f, i) => [0.3 + i * 2.9, f(), 'common-levelup', 1])],
  '레벨업_A-B-C_사냥중': [20, LEVELS.flatMap((f, i) => hunt(0.3 + i * 6.6, f()))],
  // 보스가 쓰러지는 순간 레벨이 오르고 0.35초 뒤에 전설 아이템을 얻는다. 큰 소리 셋이 가장 많이 겹치는 때다
  '레벨업_A-B-C_보스처치와_전설획득에_겹침': [14, LEVELS.flatMap((f, i) => { const at = 0.3 + i * 4.5; return [[at, game('monster-bossdie', 1), 'monster-bossdie', 1], [at, f(), 'common-levelup', 1], [at + 0.35, game('item-legend', 1), 'item-legend', 1]]; })],
  '화살발사_1현재_2견본': [11.5, [...volley(0.3, shoot), ...volley(6.1, shootNew)]],
  '화살발사_1현재_2견본_명중까지': [11.5, [...volleyHit(0.3, shoot), ...volleyHit(6.1, shootNew)]],
  '몬스터피격_1현재_2견본': [9.6, [...blows(0.3, hit), ...blows(5.2, hitNew)]],
  '몬스터피격_1현재_2견본_검격과함께': [12, [...fight(0.3, hit), ...fight(6.5, hitNew)]],
  '보스등장_1현재_2견본': [8, [[0.3, game('monster-boss', 1), 'monster-boss', 1], [4.3, mine('boss'), 'monster-boss', 1]]],
};

const server = await createServer({ server: { port: 4493, host: '127.0.0.1', strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:4493/');
  for (const [name, [sec, events]] of Object.entries(SCENES)) {
    if (!name.includes(only)) continue;
    const got = await page.evaluate(async ({ sec, events, files, volume }) => {
      const { createLimiter, volumeOf } = await import('/src/systems/AudioManager.ts');
      const { SOUNDS, DUCK } = await import('/src/data/sounds.ts');
      const { settings } = await import('/src/systems/settings.ts');
      if (volume) settings.sfx = Number(volume);
      const ctx = new OfflineAudioContext(1, Math.round(sec * 44100), 44100);
      const gains = {};
      for (const name of new Set(events.map((e) => e[1]))) gains[name] = await ctx.decodeAudioData(Uint8Array.from(atob(files[name]), (c) => c.charCodeAt(0)).buffer);
      const sfx = new GainNode(ctx, { gain: volumeOf(settings.sfx) }), soft = new GainNode(ctx);
      const { input, output } = createLimiter(ctx);
      soft.connect(sfx).connect(input); output.connect(ctx.destination);
      for (const [at, name, id, speed] of events) {
        const { rank, skip, variants } = SOUNDS[id];
        const s = new AudioBufferSourceNode(ctx, { buffer: gains[name], playbackRate: variants > 1 ? speed : 1 });
        s.connect(rank === 3 ? sfx : soft); s.start(at, skip);
        if (rank === 3) { soft.gain.setTargetAtTime(DUCK.sfx, at, 0.03); soft.gain.setTargetAtTime(1, at + DUCK.sec, 0.35); }
      }
      const d = (await ctx.startRendering()).getChannelData(0);
      let bin = ''; const b = new Uint8Array(new Float32Array(d).buffer);
      for (let i = 0; i < b.length; i += 32768) bin += String.fromCharCode(...b.subarray(i, i + 32768));
      return { raw: btoa(bin), peak: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), volume: settings.sfx };
    }, { sec, events, volume, files: Object.fromEntries([...new Set(events.map((e) => e[1]))].map((n) => [n, files[n]])) });
    const to = join(out, `${name}.mp3`);
    const raw = join(tmp, 'x.f32'); writeFileSync(raw, Buffer.from(got.raw, 'base64'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', raw, '-b:a', '192k', to]);
    console.log(name, `${sec}초`, `최대 ${got.peak.toFixed(2)}`, `효과음 음량 ${got.volume}`);
  }
} finally {
  await browser.close();
  await server.close();
}
