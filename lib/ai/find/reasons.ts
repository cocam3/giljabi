export function makeReason(quote: string, competency: string): string {
  const chars = Array.from(quote);
  const preview = chars.length > 40 ? chars.slice(0, 40).join("") + "…" : quote;
  return `공고의 "${preview}" 부분이 이 트랙의 "${competency}" 역량과 맞아요`;
}
