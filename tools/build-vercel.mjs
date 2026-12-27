/**
 * Vercel이 부르는 빌드. 운영 배포는 온라인 게임을, 프리뷰는 서버 없는 시험판을 만든다.
 * 둘 다 vercel.json의 outputDirectory(dist-online)에 놓는다. 어느 쪽인지 알 수 없으면 만들지 않는다.
 */
import { spawnSync } from 'node:child_process';

const WAYS = { production: ['build:online'], preview: ['build:preview', '--', '--outDir', 'dist-online', '--emptyOutDir'] };
const kind = process.env.VERCEL_ENV;
if (!Object.hasOwn(WAYS, kind ?? '')) {
  console.error(`VERCEL_ENV가 production이나 preview가 아닙니다(${kind ?? '없음'}). 운영 서버에 붙는 빌드가 잘못 올라가지 않도록 멈춥니다.`);
  process.exit(1);
}
console.log(`${kind} 배포: ${kind === 'production' ? '온라인 게임' : '서버 없는 시험판'}을 만듭니다`);
process.exit(spawnSync('npm', ['run', ...WAYS[kind]], { stdio: 'inherit' }).status ?? 1);
