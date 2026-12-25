/** 한글로 끝나지 않으면 받침이 없는 것으로 본다. */
function hasFinal(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 > 0;
}
/** 받침에 맞춰 을/를을 붙인다. */
export const withObject = (word: string): string => word + (hasFinal(word) ? '을' : '를');
/** 받침에 맞춰 이/가를 붙인다. */
export const withSubject = (word: string): string => word + (hasFinal(word) ? '이' : '가');
/** 받침에 맞춰 으로/로를 붙인다. ㄹ 받침 뒤에는 로를 쓴다. */
export const withDirection = (word: string): string => word + (hasFinal(word) && (word.charCodeAt(word.length - 1) - 0xac00) % 28 !== 8 ? '으로' : '로');
