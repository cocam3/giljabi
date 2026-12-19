import { loadPlanRules, type PlanRulesResult } from "@/app/(plan)/loadPlanRules";
import { RulesValidationError } from "@/lib/data";

export async function loadRoadmapRules(): Promise<{ rules: PlanRulesResult; notices: string[] }> {
  const rules = await loadPlanRules();
  if (rules.ok) return { rules, notices: [] };
  if (process.env.NODE_ENV === "development") {
    if (!process.env.VERCEL) {
      const { loadDemoRules } = await import("@/lib/db/demo/loadDevRules");
      try {
        return { rules: { ok: true, data: await loadDemoRules() }, notices: ["개발용 가짜 학교 데이터로 보여 주고 있어요"] };
      } catch (error) {
        if (!(error instanceof RulesValidationError)) throw error;
        console.error("공개 로드맵의 개발용 학교 데이터를 읽지 못했습니다", { issueCount: error.issues.length });
      }
    }
  }
  return { rules, notices: [] };
}
