/** 서버 함수 play를 진짜 PostgreSQL에 이어 시험하기 위한 준비. 게임 규칙은 배포하는 것과 같은 방법으로 묶어 쓴다. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = join(mkdtempSync(join(tmpdir(), 'chosun-play-')), 'bundle.mjs');
execFileSync(process.execPath, ['tools/build-play.mjs', file], { stdio: 'inherit' });
/** 저장소의 묶음(실제 서버에 올리는 것)이 지금 코드로 만든 것과 같은지 */
export const bundleIsFresh = readFileSync(file, 'utf8') === readFileSync('supabase/functions/play/bundle.js', 'utf8');
const { play } = await import(pathToFileURL(file).href);

/** index.ts와 같이, 우리 함수가 알린 오류만 답으로 돌려준다 */
export const playWith = (db, rand = Math.random) => async (who, body) => {
  try {
    return await play(who, JSON.parse(JSON.stringify(body)), { rand, rpc: (name, args) => db.rpc('service_role', null, name, args) });
  } catch (e) {
    if (e.code === 'P0001') return { error: e.message };
    throw e;
  }
};
