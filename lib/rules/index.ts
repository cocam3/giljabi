// 졸업요건 규칙 엔진 자리. 순수 함수만, AI 호출 금지.
export { summarizeCredits } from "./credits";
export type {
  CourseCategory,
  CreditPair,
  CreditSummary,
  ItemCredit,
  ItemCreditSource,
  TrackCreditSummary,
} from "./credits";
export { judgeGraduation } from "./graduation";
export type { GraduationStatus } from "./graduation";
export type { CreditRequirementType } from "./graduation";
export type { RequirementResult } from "./graduation";
export type { MicroDegreeResult } from "./graduation";
export type { GraduationProgress } from "./graduation";
export type { GraduationResult } from "./graduation";
export type { JudgeGraduationInput } from "./graduation";
