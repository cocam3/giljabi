import { loadRules, RulesValidationError } from "../../data/loadRules";
import { getBackendMode } from "../mode";

// 실제 데이터의 검증 오류만 개발 모드에서 가짜 CSV로 대체한다.
export async function loadDemoRules() {
  try {
    return await loadRules();
  } catch (error) {
    if (!(error instanceof RulesValidationError) || getBackendMode() !== "dev") throw error;
    return loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
  }
}
