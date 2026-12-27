/** 로그인과 가입에서 적은 것을 보내기 전에 살핀다. 마지막 판단은 언제나 서버가 하며, 규칙은 supabase/functions/signup과 같다. */
export interface AuthValues { id: string; password: string; again: string }

export const AUTH_TEXT = {
  id: '아이디는 영문 소문자, 숫자, 밑줄로 4~16자여야 합니다',
  password: '비밀번호는 8자 이상이어야 합니다. 너무 길거나 흔한 것은 쓸 수 없습니다',
  same: '아이디와 같은 비밀번호는 쓸 수 없습니다',
  again: '두 비밀번호가 서로 다릅니다',
  agree: '이용 안내와 개인정보 안내에 동의해야 가입할 수 있습니다',
  empty: '아이디와 비밀번호를 모두 적어 주세요',
} as const;
export type AuthProblem = keyof typeof AUTH_TEXT;

/** 보내는 모양으로 다듬은 아이디 */
export const cleanId = (id: string): string => id.trim().toLowerCase();
export const goodId = (id: string): boolean => /^[a-z0-9_]{4,16}$/.test(cleanId(id));
export const goodPassword = (password: string): boolean => password.length >= 8 && new TextEncoder().encode(password).length <= 72;

export function problemOf({ id, password, again }: AuthValues, joining: boolean, agreed: boolean): AuthProblem | null {
  if (!joining) return cleanId(id) && password ? null : 'empty';
  if (password !== again) return 'again';
  if (!goodId(id)) return 'id';
  if (!goodPassword(password)) return 'password';
  if (password.toLowerCase() === cleanId(id)) return 'same';
  return agreed ? null : 'agree';
}
