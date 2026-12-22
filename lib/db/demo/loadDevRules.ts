import { loadRulesWithDevFallback } from "../../data/devRules";

// 실제 데이터의 검증 오류만 개발 모드에서 가짜 CSV로 대체한다.
export async function loadDemoRules() {
  return (await loadRulesWithDevFallback()).data;
}
