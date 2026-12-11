import type { Requirement, Track } from "@/lib/data/schemas";
import type { CreditPair, CreditSummary, TrackCreditSummary } from "@/lib/rules";
import type { Roadmap } from "./schema";

/** 요건 하나의 판정 상태. 판정은 T-007 이 한다. */
export type RequirementStatus = "met" | "short" | "risk";

/** 학점·포인트 요건 하나의 판정 (총학점·전공·교양·비교과). 비학점 요건은 판정하지 않는다. */
export interface RequirementJudgement {
  /** requirements.csv rule_id */
  ruleId: string;
  /** 완료 / 계획 포함. 셀 데이터가 없으면 null (교양 목록·비교과 포인트 데이터 없음 등) */
  earned: CreditPair | null;
  /** null = 판정할 데이터가 없음. 화면은 '아직 판정할 데이터가 없어요' */
  status: RequirementStatus | null;
}

/**
 * S22 가 받는 판정 결과.
 * - ready: false → T-007 이 아직 없음. 요건 카드에 '판정 준비 중'
 * - riskComputed: false → 학기 최대 학점 데이터가 없어 졸업 위험을 계산하지 않았음
 */
export type CheckJudgement =
  | { ready: false }
  | { ready: true; requirements: RequirementJudgement[]; riskComputed: boolean };

export const JUDGEMENT_NOT_READY: CheckJudgement = { ready: false };

export type CreditRequirement = Extract<Requirement, { type: "총학점" | "전공" | "교양" | "비교과" }>;
export type NonCreditRequirement = Extract<Requirement, { type: "비학점" }>;

const typeOrder = ["총학점", "전공", "교양", "비교과", "비학점"];

export function applicableRequirements(requirements: readonly Requirement[], admissionYear: number, track1Id: string, track2Id: string | null): Requirement[] {
  return requirements.map((row, index) => ({ row, index })).filter(({ row }) =>
    row.applies_from <= admissionYear
    && (row.applies_until === undefined || admissionYear <= row.applies_until)
    && (row.applies_track === "ALL" || row.applies_track === track1Id || (track2Id !== null && row.applies_track === track2Id)),
  ).sort((a, b) => typeOrder.indexOf(a.row.type) - typeOrder.indexOf(b.row.type)
    || trackOrder(a.row.applies_track, track1Id, track2Id) - trackOrder(b.row.applies_track, track1Id, track2Id)
    || a.index - b.index).map(({ row }) => row);
}

function trackOrder(trackId: string, track1Id: string, track2Id: string | null): number {
  return trackId === "ALL" ? 0 : trackId === track1Id ? 1 : trackId === track2Id ? 2 : 3;
}

export function requirementTitle(row: Requirement, tracks: readonly Track[]): string {
  const title = row.type === "비학점" ? "비학점 요건" : row.type;
  if (row.applies_track === "ALL") return title;
  return `${title} · ${tracks.find((track) => track.track_id === row.applies_track)?.name ?? row.applies_track}`;
}

export interface RequirementCardView { title: string; requiredText: string; earnedText: string | null; statusText: string }

export function requirementCardView(row: CreditRequirement, tracks: readonly Track[], judgement: CheckJudgement): RequirementCardView {
  const found = judgement.ready ? judgement.requirements.find((entry) => entry.ruleId === row.rule_id) : undefined;
  const unit = row.type === "비교과" ? "포인트" : "학점";
  let earnedText: string | null = null;
  let statusText = "판정 준비 중";
  if (found) {
    earnedText = found.earned === null ? "아직 셀 데이터가 없어요" : `완료 ${found.earned.completed}${unit} / 계획 포함 ${found.earned.withPlanned}${unit}`;
    statusText = found.status === "met" ? "충족" : found.status === "short" ? "부족" : found.status === "risk" ? "졸업 위험" : "아직 판정할 데이터가 없어요";
  }
  return { title: requirementTitle(row, tracks), requiredText: `필요 ${row.value}${unit}`, earnedText, statusText };
}

export function riskNotice(judgement: CheckJudgement): string | null {
  return judgement.ready && !judgement.riskComputed ? "학기당 최대 학점 정보가 없어 졸업 위험은 아직 계산하지 않아요" : null;
}

export interface CreditTableRow { label: string; completed: number | null; withPlanned: number | null }

export function creditTableRows(summary: TrackCreditSummary): CreditTableRow[] | null {
  if (!summary.hasData) return null;
  return [
    { label: "전공기초(전기)", ...summary.byCategory.전기 },
    { label: "전공필수(전필)", ...summary.byCategory.전필 },
    { label: "전공선택(전선)", ...summary.byCategory.전선 },
    { label: "교양", completed: null, withPlanned: null },
    { label: "비교과", completed: null, withPlanned: null },
  ];
}

export function creditNotices(summary: CreditSummary, roadmap: Roadmap): { shared: string[]; needsCheck: string[]; dataIssues: string[] } {
  const courseName = (itemId: string, courseCode: string) => {
    const item = roadmap.items.find((entry) => entry.id === itemId && entry.kind === "course");
    return item?.kind === "course" ? item.courseName : courseCode;
  };
  return {
    shared: summary.sharedCourses.map(({ itemId, courseCode }) => courseName(itemId, courseCode)),
    needsCheck: summary.needsCheck.map(({ itemId, courseCode }) => courseName(itemId, courseCode)),
    // 학생이 어느 과목인지 알 수 있게 과목 이름(없으면 코드)을 앞에 붙인다.
    dataIssues: summary.dataIssues.map(({ courseCode, message }) => {
      const item = roadmap.items.find((entry) => entry.kind === "course" && entry.courseCode === courseCode);
      return `${item?.kind === "course" ? item.courseName : courseCode}: ${message}`;
    }),
  };
}
