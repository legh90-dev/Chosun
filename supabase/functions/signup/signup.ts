/** 초대 코드로 가입하는 규칙. 서버에 묻는 일은 모두 deps로 받으므로 Deno 밖에서도 시험할 수 있다. */
export interface SignupDeps {
  /** DB 함수 signup_check와 signup_finish */
  check(code: string, loginId: string): Promise<string>;
  finish(code: string, loginId: string, userId: string): Promise<string>;
  /** 이미 있는 계정이면 null */
  createUser(email: string, password: string): Promise<string | null>;
  deleteUser(id: string): Promise<void>;
}
export type SignupResult = 'ok' | 'id' | 'password' | 'invite' | 'taken' | 'busy' | 'server';

/** 로그인 서버는 이메일만 받으므로 아이디를 받을 수 없는 주소로 바꿔 넣는다. src/online/api.ts와 같아야 한다. */
export const emailOf = (loginId: string): string => `${loginId}@players.chosun-rpg.invalid`;

export async function signup(input: unknown, deps: SignupDeps): Promise<SignupResult> {
  const { loginId, password, code } = (input ?? {}) as Record<string, unknown>;
  if (typeof loginId !== 'string' || !/^[a-z0-9_]{4,16}$/.test(loginId)) return 'id';
  if (typeof password !== 'string' || password.length < 8 || new TextEncoder().encode(password).length > 72) return 'password';
  if (typeof code !== 'string' || code.length > 40) return 'invite';
  const ready = await deps.check(code, loginId);
  if (ready !== 'ok') return ready as SignupResult;
  const id = await deps.createUser(emailOf(loginId), password);
  if (id === null) return 'taken';
  try {
    const done = await deps.finish(code, loginId, id);
    if (done === 'ok') return 'ok';
    await deps.deleteUser(id);
    return done as SignupResult;
  } catch {
    // 초대를 쓰지 못한 계정은 남기지 않는다. 남더라도 회원 정보가 없어 아무것도 할 수 없다.
    await deps.deleteUser(id).catch(() => undefined);
    return 'server';
  }
}
