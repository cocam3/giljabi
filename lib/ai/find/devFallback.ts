// 서버 전용. 배포와 테스트에서는 가짜 데이터를 읽지 않는다.
import { devDataNotice, loadRulesWithDevFallback } from "@/lib/data";

export { devDataNotice } from "@/lib/data";
export const devAiNotice = "개발용 가짜 추천이에요. 실제 AI 결과가 아니에요";

export function isDevFallbackAllowed(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL;
}

export async function loadFindRules() {
  const { data, isFake } = await loadRulesWithDevFallback();
  return { rules: data, notices: isFake ? [devDataNotice] : [] };
}
