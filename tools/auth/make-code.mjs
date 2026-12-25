/**
 * 관리자와 개발자의 인증 코드를 새로 만든다. 게임에는 해시만 넣고 코드 원문은 저장소에 올리지 않는다.
 *   node tools/auth/make-code.mjs           코드를 화면에 보여 주고 src/data/accounts.ts를 새로 쓴다
 * 새로 만들면 이전 코드는 더 쓸 수 없다. 화면에 나온 코드는 다시 볼 수 없으니 따로 보관한다.
 */
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

// 헷갈리는 0, O, 1, I, L은 뺀다
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ITERATIONS = 120000;
const makeCode = () => {
  const out = [];
  while (out.length < 20) for (const b of randomBytes(32)) if (b < 248 && out.length < 20) out.push(LETTERS[b % LETTERS.length]);
  return out.join('').replace(/(.{5})(?=.)/g, '$1-');
};
const accounts = ['admin', 'developer'].map((role) => {
  const code = makeCode();
  const salt = randomBytes(12).toString('hex');
  console.log(`${role}: ${code}`);
  return { role, salt, iterations: ITERATIONS, hash: pbkdf2Sync(code.replaceAll('-', ''), salt, ITERATIONS, 32, 'sha256').toString('hex') };
});
writeFileSync('src/data/accounts.ts', `import type { Role } from '../systems/authority';

export interface AccountHash {
  role: Role;
  salt: string;
  iterations: number;
  hash: string;
}

/** 인증 코드의 해시. 코드 원문은 들어 있지 않다. tools/auth/make-code.mjs가 만든다 */
export const ACCOUNTS: readonly AccountHash[] = [
${accounts.map((a) => `  { role: '${a.role}', salt: '${a.salt}', iterations: ${a.iterations}, hash: '${a.hash}' },`).join('\n')}
];
`);
