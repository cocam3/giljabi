import { loadPlanRules, type PlanRulesResult } from "@/app/(plan)/loadPlanRules";
import { devDataNotice } from "@/lib/data";

export async function loadRoadmapRules(): Promise<{ rules: PlanRulesResult; notices: string[] }> {
  const rules = await loadPlanRules();
  return { rules, notices: rules.ok && rules.isFake ? [devDataNotice] : [] };
}
