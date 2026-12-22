// 서버 전용. Node fs를 사용하는 학교 규칙 로더를 클라이언트에서 import하지 않는다.
import { getBackendMode } from "@/lib/db/mode";
import { loadRules, RulesValidationError } from "./loadRules";
import type { RuleData } from "./schemas";

export const devDataNotice = "개발용 가짜 학교 데이터로 보여 주고 있어요";

export function isDevRulesFallbackAllowed(): boolean {
  return getBackendMode() === "dev";
}

export async function loadRulesWithDevFallback(): Promise<{ data: RuleData; isFake: boolean }> {
  try {
    return { data: await loadRules(), isFake: false };
  } catch (error) {
    if (!(error instanceof RulesValidationError)) throw error;
    // 배포 빌드의 의존성 추적에 가짜 CSV 경로가 포함되지 않도록 직접 조건을 둔다.
    if (process.env.NODE_ENV === "development") {
      if (isDevRulesFallbackAllowed()) {
        console.warn("학교 데이터(data/rules)를 읽지 못해 개발용 가짜 데이터를 씁니다", {
          issueCount: error.issues.length,
          issues: error.issues.slice(0, 5).map(({ file, line, column, message }) => ({
            file, line, column, message: message.split(" (입력값: ", 1)[0],
          })),
        });
        return {
          data: await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" }),
          isFake: true,
        };
      }
    }
    throw error;
  }
}
