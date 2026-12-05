// 서버 전용. 배포와 테스트에서는 가짜 데이터를 읽지 않는다.
import { loadRules, RulesValidationError } from "@/lib/data";

export const devDataNotice = "개발용 가짜 학교 데이터로 보여 주고 있어요";
export const devAiNotice = "개발용 가짜 추천이에요. 실제 AI 결과가 아니에요";

export function isDevFallbackAllowed(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL;
}

export async function loadFindRules() {
  try {
    return { rules: await loadRules(), notices: [] as string[] };
  } catch (error) {
    if (!(error instanceof RulesValidationError) || !isDevFallbackAllowed()) throw error;
    return {
      rules: await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" }),
      notices: [devDataNotice],
    };
  }
}
