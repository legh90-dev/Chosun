/** 받침에 맞춰 을/를을 붙인다. 한글로 끝나지 않으면 를을 쓴다. */
export function withObject(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code < 11172 && code % 28 > 0 ? '을' : '를'}`;
}
