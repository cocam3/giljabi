// 서버 전용: 학교 규칙 CSV를 읽어 페이지에 필요한 데이터만 전달한다.
import { loadRules, RulesValidationError, type RuleData } from "@/lib/data";

export type PlanRulesResult = { ok: true; data: RuleData } | { ok: false };

export async function loadPlanRules(): Promise<PlanRulesResult> {
  "use cache";
  try {
    return { ok: true, data: await loadRules() };
  } catch (error) {
    if (!(error instanceof RulesValidationError)) throw error;
    console.error("학교 데이터(data/rules)를 읽지 못했습니다", {
      issueCount: error.issues.length,
      issues: error.issues.slice(0, 5).map(({ file, line, column, message }) => ({ file, line, column, message })),
    });
    return { ok: false };
  }
}
