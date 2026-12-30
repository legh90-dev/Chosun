/**
 * 열 단계 숙련을 더해도 이미 있던 무공이 그대로인지, 지금 운영 중인 코드와 나란히 돌려 견준다. 운영 서버에는 연결하지 않는다.
 * 사용법: npm run test:mastery            한 글자라도 다르면 실패
 *         npm run test:mastery -- balance 단계마다의 피해와 사냥 속도
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

/** 운영에 올라가 있는 판 */
const LIVE = 'd224bd2';
const dir = mkdtempSync(join(tmpdir(), 'mastery-'));
const run = async (name, tree, arg) => {
  cpSync('tests/release/mastery-compare.ts', join(tree, 'tools/balance/compare-tmp.ts'));
  const out = join(dir, `${name}-out`);
  await build({ configFile: false, root: tree, logLevel: 'error', build: { ssr: join(tree, 'tools/balance/compare-tmp.ts'), outDir: out, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'run.mjs' } } } });
  return JSON.parse(execFileSync(process.execPath, [join(out, 'run.mjs')], { env: { ...process.env, COMPARE: arg }, maxBuffer: 1 << 28 }).toString().trim().split('\n').at(-1));
};
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [mastery] ${name}${detail ? `  (${detail})` : ''}`);
};
try {
  const now = join(dir, 'now');
  mkdirSync(now);
  for (const part of ['src', 'tools', 'package.json', 'tsconfig.json']) cpSync(part, join(now, part), { recursive: true });
  symlinkSync(resolve('node_modules'), join(now, 'node_modules'));
  if (process.argv[2] === 'balance') {
    for (const { who, rows } of await run('now', now, 'balance')) {
      const [base] = rows;
      for (const r of rows) console.log(who.padEnd(20), String(r.art).padStart(9), `피해 ${((r.dealt / base.dealt - 1) * 100).toFixed(1).padStart(6)}%`, `처치 ${String(r.kills).padStart(5)}`, `준보스 ${r.boss.map((b) => b ?? '짐').join('/')}초`);
    }
  } else {
    const live = join(dir, 'live');
    mkdirSync(live);
    execFileSync('tar', ['-x', '-C', live], { input: execFileSync('git', ['archive', LIVE, 'src', 'tools', 'package.json', 'tsconfig.json'], { maxBuffer: 1 << 30 }) });
    symlinkSync(resolve('node_modules'), join(live, 'node_modules'));
    const [a, b] = [await run('live', live, 'same'), await run('now', now, 'same')];
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    check('무공 16종의 피해 배율, 범위, 대상, 재사용, MP가 숙련도 여섯 지점에서 모두 같다', a.grid.length === 96 && same(a.grid, b.grid), `${a.grid.length}가지`);
    check('무형검은 앞서 쌓은 수련의 단계와 공격력이 열 단계의 경계 모두에서 같다', same(a.muhyeong, b.muhyeong), a.muhyeong.map(([d, i, r]) => `${d}:${i + 1}단계 ${r * 100}%`).join(', '));
    check('지어낸 기록 여섯 가지의 능력치가 같다', a.people.every((p, i) => same(p.stats, b.people[i].stats)));
    check('저장과 서버에서 읽고 쓰는 기록이 한 글자도 다르지 않다', a.people.every((p, i) => p.saved === b.people[i].saved && p.again === b.people[i].again));
    check('60초 자동사냥의 모든 피해, 처치, 무공 사용, 숙련 상승이 같다', a.people.every((p, i) => same(p.hunts, b.people[i].hunts)) && a.people[0].hunts[0].skillUses > 5, a.people.map((p) => `처치 ${p.hunts[0].kills} 무공 ${p.hunts[0].skillUses}`).join(', '));
    check('준보스를 잡는 시간이 같다', a.people.every((p, i) => p.boss === b.people[i].boss), a.people.map((p) => p.boss ?? '짐').join(', '));
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
