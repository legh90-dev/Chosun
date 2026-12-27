import { ACCOUNTS, type AccountHash } from '../data/accounts';
import type { SaveStorage } from './save';

/** 관리자와 개발자는 서로 다른 계정이다. 한쪽 권한으로 다른 쪽 기능을 쓸 수 없다 */
export type Role = 'admin' | 'developer';
export const ROLE_LABEL: Record<Role, string> = { admin: '관리자', developer: '개발자' };
export type Permission = 'expMultiplier' | 'expEvent' | 'devShop' | 'testExp';
const REQUIRED: Record<Permission, Role> = { expMultiplier: 'admin', expEvent: 'admin', devShop: 'developer', testExp: 'developer' };

/** 게임 규칙이 아는 것은 이 한 가지다. 누가 어떻게 확인했는지는 모른다 */
export interface Authority {
  can(permission: Permission): boolean;
}
export const GUEST: Authority = Object.freeze({ can: () => false });

/**
 * 인증 코드로 계정을 확인하는 곳. 지금은 기기 안에서 확인하지만, 서버가 생기면 이 자리에
 * 서버에 물어보는 구현을 넣으면 된다. 나머지 코드는 바꾸지 않아도 된다.
 */
export interface AccountProvider {
  /** 코드가 맞으면 그 계정의 권한, 아니면 null */
  verify(code: string): Promise<Role | null>;
}

const toHex = (buffer: ArrayBuffer): string => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** 띄어쓰기, 붙임표, 대소문자는 구분하지 않는다 */
export const cleanCode = (code: string): string => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** 코드를 되돌릴 수 없는 값으로 바꾼다. tools/auth/make-code.mjs와 계산이 같아야 한다. */
export async function hashCode(code: string, salt: string, iterations: number): Promise<string> {
  const { subtle } = globalThis.crypto;
  const text = new TextEncoder();
  const key = await subtle.importKey('raw', text.encode(cleanCode(code)), 'PBKDF2', false, ['deriveBits']);
  return toHex(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations }, key, 256));
}

/**
 * 서버가 없는 동안 쓰는 확인 방법. 코드 원문은 어디에도 없고 해시만 들어 있으므로, 저장소의 값을 고쳐서는 권한을 얻을 수 없다.
 * 그러나 게임이 통째로 플레이어의 기기에서 실행되므로 실제 보안 인증은 아니다. 코드를 직접 고칠 수 있는 사람은 막을 수 없다.
 */
export class LocalAccounts implements AccountProvider {
  constructor(private readonly accounts: readonly AccountHash[] = ACCOUNTS) {}

  async verify(code: string): Promise<Role | null> {
    if (cleanCode(code).length < 8) return null;
    for (const { role, salt, iterations, hash } of this.accounts) if ((await hashCode(code, salt, iterations)) === hash) return role;
    return null;
  }
}

export type SignInResult = 'ok' | 'wrong' | 'unavailable';
export const ACCOUNT_KEY = 'chosun-rpg-account';

/** 지금 로그인한 계정. 권한은 진행 기록과 따로 두며, 시작할 때마다 코드를 다시 확인한다. */
export class Account implements Authority {
  /** 확인을 마친 권한. 저장된 값을 그대로 믿지 않으므로 여기에만 있다 */
  readonly #roles = new Map<Role, string>();
  readonly #provider: AccountProvider;
  onChange: () => void = () => undefined;

  constructor(
    provider: AccountProvider,
    private readonly storage: SaveStorage | null,
    /** 인증 코드를 받는지. 온라인에서는 서버가 권한을 정하므로 받지 않는다 */
    readonly takesCodes = true,
  ) {
    this.#provider = provider;
  }

  get roles(): Role[] {
    return [...this.#roles.keys()];
  }

  can(permission: Permission): boolean {
    return this.#roles.has(REQUIRED[permission]);
  }

  /** 지난번에 쓴 코드가 지금도 맞는지 확인한다. 맞지 않는 것은 버린다. */
  async restore(): Promise<void> {
    let codes: unknown;
    try {
      codes = (JSON.parse(this.storage?.getItem(ACCOUNT_KEY) ?? '{}') as { codes?: unknown } | null)?.codes;
    } catch {
      return;
    }
    if (!Array.isArray(codes)) return;
    for (const code of codes.slice(0, 4)) if (typeof code === 'string') await this.check(code).catch(() => null);
  }

  private async check(code: string): Promise<Role | null> {
    const role = await this.#provider.verify(code);
    if (role) this.#roles.set(role, cleanCode(code));
    return role;
  }

  async signIn(code: string): Promise<SignInResult> {
    let role: Role | null;
    try {
      role = await this.check(code);
    } catch {
      return 'unavailable';
    }
    if (!role) return 'wrong';
    this.remember();
    this.onChange();
    return 'ok';
  }

  signOut(): void {
    this.#roles.clear();
    this.remember();
    this.onChange();
  }

  private remember(): void {
    try {
      this.storage?.setItem(ACCOUNT_KEY, JSON.stringify({ codes: [...this.#roles.values()] }));
    } catch {
      // 이번 접속에만 적용된다.
    }
  }
}
