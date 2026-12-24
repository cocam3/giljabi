import type { Course, MicroDegree, Requirement, Track } from "@/lib/data/schemas";
import type { CourseCategory, CreditPair, CreditSummary, GraduationResult, TrackCreditSummary } from "@/lib/rules";
import type { Roadmap } from "./schema";
import { coursePanelRows, type CoursePanelRow } from "./panel";
import { TERM_ORDER } from "./terms";

/** 요건 하나의 판정 상태. 판정은 T-007 이 한다. */
export type RequirementStatus = "met" | "planned" | "short" | "risk";

/** 학점·포인트 요건 하나의 판정 (총학점·전공·교양·비교과). 비학점 요건은 판정하지 않는다. */
export interface RequirementJudgement {
  /** requirements.csv rule_id */
  ruleId: string;
  /** 완료 / 계획 포함. 셀 데이터가 없으면 null (교양 목록·비교과 포인트 데이터 없음 등) */
  earned: CreditPair | null;
  /** null = 판정할 데이터가 없음. 화면은 '아직 판정할 데이터가 없어요' */
  status: RequirementStatus | null;
  /** 이 요건을 채울 수 있는 이수구분. [로드맵에 넣기] 과목 목록에 쓴다. 모르면 빈 배열 */
  fillCategories: CourseCategory[];
  /** 계획 포함 기준으로 모자란 양(학점·포인트). 충족이면 0, 모르면 null */
  shortBy: number | null;
  /** CSV 비고와 판정 근거를 합친 글 */
  note: string | null;
}

/** 마이크로디그리 하나의 진행. 이름은 micro_degrees.csv 에서 md_id 로 찾는다 */
export interface MicroDegreeProgress { mdId: string; earned: CreditPair; required: number | null; needsApplication: boolean }

/**
 * S22 가 받는 판정 결과.
 * - ready: false → 판정 결과 없음. 요건 카드에 '판정 준비 중'
 * - riskComputed: false → 학기 최대 학점 데이터가 없어 졸업 위험을 계산하지 않았음
 */
export type CheckJudgement =
  | { ready: false }
  | {
      ready: true;
      requirements: RequirementJudgement[];
      riskComputed: boolean;
      microDegrees: MicroDegreeProgress[];
      notes: string[];
    };

export const JUDGEMENT_NOT_READY: CheckJudgement = { ready: false };

export function toCheckJudgement(result: GraduationResult): CheckJudgement {
  return {
    ready: true,
    requirements: result.requirements.map(({ ruleId, earned, status, fillCategories, shortBy, basis }) => ({
      ruleId, earned, status, fillCategories, shortBy, note: basis.note,
    })),
    riskComputed: result.riskComputed,
    microDegrees: result.microDegrees,
    notes: result.notes,
  };
}

export interface ProgressView {
  graduationCredits: string;
  roadmapItems: string;
}

export function progressView(result: GraduationResult, admissionYear: number | null): ProgressView {
  const { graduationCredits, roadmapItems } = result.progress;
  let creditText = admissionYear === null
    ? "입학년도를 넣으면 필요 학점을 보여 줘요"
    : "내 입학년도의 졸업학점 데이터가 아직 없어요";
  if (graduationCredits) {
    const required = Math.max(...result.requirements.filter((row) => row.type === "총학점").map((row) => row.required));
    const completed = Math.round(graduationCredits.completedRatio * 100);
    const planned = Math.round(graduationCredits.plannedRatio * 100);
    creditText = `필요 ${required}학점 · 완료 ${completed}% · 계획 포함 ${planned}%`;
  }
  return {
    graduationCredits: creditText,
    roadmapItems: roadmapItems.total === 0
      ? "아직 넣은 항목이 없어요"
      : `항목 ${roadmapItems.total}개 중 ${roadmapItems.done}개 완료`,
  };
}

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

const statusLabels: Record<RequirementStatus, string> = {
  met: "충족",
  planned: "계획대로면 충족",
  short: "부족",
  risk: "졸업 위험",
};

export function requirementNoteText(row: Requirement, found: RequirementJudgement | null): string | null {
  return found?.note ?? row.note ?? null;
}

export function requirementCardView(row: CreditRequirement, tracks: readonly Track[], judgement: CheckJudgement): RequirementCardView {
  const found = judgementFor(judgement, row.rule_id) ?? undefined;
  const unit = row.type === "비교과" ? "포인트" : "학점";
  let earnedText: string | null = null;
  let statusText = "판정 준비 중";
  if (found) {
    earnedText = found.earned === null ? "아직 셀 데이터가 없어요" : `완료 ${found.earned.completed}${unit} / 계획 포함 ${found.earned.withPlanned}${unit}`;
    statusText = found.status === null ? "아직 판정할 데이터가 없어요" : statusLabels[found.status];
  }
  return { title: requirementTitle(row, tracks), requiredText: `필요 ${row.value}${unit}`, earnedText, statusText };
}

export function judgementFor(judgement: CheckJudgement, ruleId: string): RequirementJudgement | null {
  return judgement.ready ? judgement.requirements.find((entry) => entry.ruleId === ruleId) ?? null : null;
}

export function shortageText(row: CreditRequirement, found: RequirementJudgement): string | null {
  if ((found.status !== "short" && found.status !== "risk") || found.shortBy === null || found.shortBy <= 0) return null;
  return `${found.shortBy}${row.type === "비교과" ? "포인트" : "학점"} 더 필요해요`;
}

export interface JudgementCourseView {
  itemId: string;
  name: string;
  category: string;
  credits: number;
  term: Roadmap["items"][number]["term"];
  completed: boolean;
  countedInText: string | null;
}

export interface JudgementReasonView {
  hasData: boolean;
  comparisonText: string;
  trackId: string | null;
  trackReason: string | null;
  categories: CreditTableRow[];
  courses: JudgementCourseView[];
  source: string;
  asOf: string;
  note: string | null;
}

/** 판정을 다시 하지 않고, 엔진이 돌려준 숫자와 과목별 계산 근거를 화면용으로 옮긴다. */
export function judgementReasonView(
  row: CreditRequirement,
  found: RequirementJudgement | null,
  summary: CreditSummary,
  roadmap: Roadmap,
  courses: readonly Course[],
): JudgementReasonView {
  const view: JudgementReasonView = {
    hasData: false,
    comparisonText: "판정할 데이터가 없어요",
    trackId: null,
    trackReason: null,
    categories: [],
    courses: [],
    source: row.source,
    asOf: row.as_of,
    note: requirementNoteText(row, found),
  };
  if (!found || found.status === null || found.earned === null || found.shortBy === null) return view;

  view.hasData = true;
  const unit = row.type === "비교과" ? "포인트" : "학점";
  const outcome = found.shortBy > 0 ? `${found.shortBy}${unit} 부족` : statusLabels[found.status];
  view.comparisonText = `필요 ${row.value}${unit} · 계획 포함 ${found.earned.withPlanned}${unit} → ${outcome}`;

  const tracks = [summary.track1, ...(summary.track2 ? [summary.track2] : [])];
  // 전공 판정에 사용된 완료·계획 포함 값과 일치하는 트랙을 찾는다.
  // 두 값이 모두 같은 동률이면 엔진과 같은 요약 순서(1트랙 우선)를 유지한다.
  const matchingTracks = row.type === "전공" ? tracks.filter((track) => {
    if (!track.hasData || (row.applies_track !== "ALL" && row.applies_track !== track.trackId)) return false;
    const pairs = Object.values(track.byCategory);
    const sum = (key: keyof CreditPair) => Math.round(pairs.reduce((total, pair) => total + pair[key], 0) * 100) / 100;
    return sum("completed") === found.earned?.completed && sum("withPlanned") === found.earned?.withPlanned;
  }) : [];
  const selected = matchingTracks[0];
  if (selected) {
    view.trackId = selected.trackId;
    view.trackReason = row.applies_track !== "ALL" ? "이 트랙에 적용되는 요건이에요"
      : matchingTracks.length > 1 ? "두 트랙의 완료·계획 포함 학점이 같아 1트랙을 기준으로 판정했어요"
        : summary.track2 ? "두 트랙 중 더 모자란 쪽을 기준으로 판정했어요"
        : "선택한 1트랙을 기준으로 판정했어요";
    // 필요 학점은 CSV 비고에서 추출하지 않는다. 완료·계획 포함만 표시한다.
    view.categories = creditTableRows(selected)?.slice(0, 3) ?? [];
  }

  if (row.type !== "총학점" && !selected) return view;
  const itemsById = new Map(roadmap.items.map((item) => [item.id, item]));
  const sharedById = new Map(summary.sharedCourses.map((item) => [item.itemId, item.countedIn]));
  view.courses = summary.items.flatMap((credit): JudgementCourseView[] => {
    if (credit.duplicateOf !== null) return [];
    const item = itemsById.get(credit.itemId);
    if (!item || (item.kind !== "course" && item.kind !== "otherCourse")) return [];
    const countedIn = sharedById.get(item.id);
    const trackKey = selected ? (selected === summary.track1 ? "track1" : "track2") : null;
    const category = trackKey === "track1" ? credit.track1Category : credit.track2Category;
    if (selected && (category === null || (countedIn !== undefined && countedIn !== trackKey))) return [];
    const trackId = selected?.trackId ?? (countedIn ? summary[countedIn]?.trackId : null);
    const course = item.kind === "course" ? courses.find((course) =>
      course.course_code === item.courseCode && course.track_id === (trackId ?? item.trackId),
    ) : undefined;
    return [{
      itemId: item.id,
      name: course?.course_name ?? (item.kind === "course" ? item.courseName : item.name),
      category: selected ? category ?? "이수구분 확인 필요" : item.kind === "otherCourse" ? "기타 과목" : course?.category ?? "이수구분 확인 필요",
      // 전공은 해당 트랙 CSV 학점, 총학점은 엔진의 항목별 학점이다.
      credits: selected ? course?.credits ?? credit.credits : credit.credits,
      term: credit.term,
      completed: credit.completed,
      countedInText: countedIn === undefined ? null : countedIn === "track1" ? "1트랙에 셈" : "2트랙에 셈",
    }];
  }).sort((a, b) => TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term));
  return view;
}

export function fillCourseRows(row: CreditRequirement, found: RequirementJudgement, roadmap: Roadmap, courses: readonly Course[]): CoursePanelRow[] {
  if ((found.status !== "short" && found.status !== "risk") || found.fillCategories.length === 0) return [];
  const allowedTracks = row.applies_track === "ALL"
    ? [roadmap.track1Id, ...(roadmap.track2Id ? [roadmap.track2Id] : [])]
    : [row.applies_track];
  const seen = new Set<string>();
  return coursePanelRows(courses, roadmap, { targetTerm: "1-1", query: "" })
    .flatMap((group) => group.rows)
    .filter((course) => {
      if (!found.fillCategories.includes(course.category) || course.existingTerm !== null || !allowedTracks.includes(course.trackId) || seen.has(course.courseCode)) return false;
      seen.add(course.courseCode);
      return true;
    })
    .sort((a, b) => TERM_ORDER.indexOf(a.recommendedTerm) - TERM_ORDER.indexOf(b.recommendedTerm));
}

export function microDegreeRows(judgement: CheckJudgement, microDegrees: readonly MicroDegree[]): { mdId: string; name: string; source: string | null; earnedText: string; requiredText: string; needsApplication: boolean }[] {
  if (!judgement.ready) return [];
  return judgement.microDegrees.map((progress) => {
    const row = microDegrees.find((entry) => entry.md_id === progress.mdId);
    return {
      mdId: progress.mdId,
      name: row?.name ?? progress.mdId,
      source: row?.source ?? null,
      earnedText: `완료 ${progress.earned.completed}학점 / 계획 포함 ${progress.earned.withPlanned}학점`,
      requiredText: progress.required === null ? "필요 학점 데이터가 아직 없어요" : `필요 ${progress.required}학점`,
      needsApplication: progress.needsApplication,
    };
  });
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

export function creditNotices(summary: CreditSummary, roadmap: Roadmap): { shared: string[]; sharedMessage: string | null; needsCheck: string[]; dataIssues: string[] } {
  const courseName = (itemId: string, courseCode: string) => {
    const item = roadmap.items.find((entry) => entry.id === itemId && entry.kind === "course");
    return item?.kind === "course" ? item.courseName : courseCode;
  };
  const track1Count = summary.sharedCourses.filter(({ countedIn }) => countedIn === "track1").length;
  const track2Count = summary.sharedCourses.filter(({ countedIn }) => countedIn === "track2").length;
  return {
    shared: summary.sharedCourses.map(({ itemId, courseCode }) => courseName(itemId, courseCode)),
    sharedMessage: summary.sharedCourses.length === 0 ? null
      : `두 트랙에 모두 있는 과목 ${summary.sharedCourses.length}개는 한 트랙에만 셌어요 (1트랙 ${track1Count}개 · 2트랙 ${track2Count}개). 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요.`,
    needsCheck: summary.needsCheck.map(({ itemId, courseCode }) => courseName(itemId, courseCode)),
    // 학생이 어느 과목인지 알 수 있게 과목 이름(없으면 코드)을 앞에 붙인다.
    dataIssues: summary.dataIssues.map(({ courseCode, message }) => {
      const item = roadmap.items.find((entry) => entry.kind === "course" && entry.courseCode === courseCode);
      return `${item?.kind === "course" ? item.courseName : courseCode}: ${message}`;
    }),
  };
}
