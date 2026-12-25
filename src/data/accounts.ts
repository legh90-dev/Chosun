import type { Role } from '../systems/authority';

export interface AccountHash {
  role: Role;
  salt: string;
  iterations: number;
  hash: string;
}

/** 인증 코드의 해시. 코드 원문은 들어 있지 않다. tools/auth/make-code.mjs가 만든다 */
export const ACCOUNTS: readonly AccountHash[] = [
  { role: 'admin', salt: '24407f516bc13af42d57ff96', iterations: 120000, hash: '555907080ab8fe083d86a695b12f5c2bdab70b97e2f50fdf87a63741a7545013' },
  { role: 'developer', salt: '1aef8ba187e463de2bfcb08d', iterations: 120000, hash: '57d050b94d1cef2ca1ff311b5a0bdfe9b71fec0a5f3aa020e6ce00899ac54dde' },
];
