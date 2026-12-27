/** 누구나 가입하는 규칙. 서버에 묻는 일은 모두 deps로 받으므로 Deno 밖에서도 시험할 수 있다. */
export interface SignupDeps {
  /** DB 함수 signup_open_check와 signup_open */
  check(loginId: string, email: string): Promise<string>;
  open(loginId: string, userId: string): Promise<string>;
  /** 이미 있는 계정이면 taken, 로그인 서버가 비밀번호를 받지 않으면 password */
  createUser(email: string, password: string): Promise<{ id: string } | 'taken' | 'password'>;
  deleteUser(id: string): Promise<void>;
}
export type SignupResult = 'ok' | 'id' | 'password' | 'same' | 'taken' | 'busy' | 'later' | 'server';

/** 로그인 서버는 이메일만 받으므로 아이디를 받을 수 없는 주소로 바꿔 넣는다. src/online/api.ts와 같아야 한다. */
export const emailOf = (loginId: string): string => `${loginId}@players.chosun-rpg.invalid`;

/** 아이디와 비밀번호만 읽는다. 역할이나 레벨 같은 다른 값을 보내도 쓰지 않는다. */
export async function signup(input: unknown, deps: SignupDeps): Promise<SignupResult> {
  const { loginId, password } = (input ?? {}) as Record<string, unknown>;
  if (typeof loginId !== 'string' || !/^[a-z0-9_]{4,16}$/.test(loginId)) return 'id';
  if (typeof password !== 'string' || password.length < 8 || new TextEncoder().encode(password).length > 72) return 'password';
  if (password.toLowerCase() === loginId) return 'same';
  const ready = await deps.check(loginId, emailOf(loginId));
  if (ready !== 'ok') return ready as SignupResult;
  const made = await deps.createUser(emailOf(loginId), password);
  if (typeof made === 'string') return made;
  try {
    const done = await deps.open(loginId, made.id);
    if (done === 'ok') return 'ok';
    await deps.deleteUser(made.id);
    return done as SignupResult;
  } catch {
    // 끝맺지 못한 계정은 남기지 않는다. 남더라도 회원 정보가 없어 아무것도 할 수 없다.
    await deps.deleteUser(made.id).catch(() => undefined);
    return 'server';
  }
}

/** 접속한 곳. IPv6는 한 집이 많은 주소를 가지므로 앞의 네 마디만 본다. */
export function placeOf(address: string): string {
  if (!address.includes(':')) return address;
  const [head, tail] = address.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':');
}
