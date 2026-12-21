import type { Requirement, RuleData } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap/schema";
import { summarizeCredits, type CourseCategory, type CreditPair, type CreditSummary } from "./credits";

/** met = 완료만으로 충족 / planned = 계획대로 하면 충족 / short = 계획을 다 해도 부족 */
export type GraduationStatus = "met" | "planned" | "short";

export type CreditRequirementType = "총학점" | "전공" | "교양" | "비교과";

export interface RequirementResult {
  /** requirements.csv rule_id */
  ruleId: string;
  type: CreditRequirementType;
  /** requirements.csv value (학점, 비교과는 포인트) */
  required: number;
  /** 완료 / 계획 포함. 셀 데이터가 없으면 null */
  earned: CreditPair | null;
  /** null = 판정할 데이터가 없음 */
  status: GraduationStatus | null;
  /** max(0, required - earned.withPlanned). earned 가 null 이면 null */
  shortBy: number | null;
  /** 이 요건을 채울 수 있는 이수구분. 모르면 빈 배열 */
  fillCategories: CourseCategory[];
  basis: {
    source: string;
    asOf: string;
    /** requirements.csv note 와 이 엔진이 붙인 설명. 둘 다 없으면 null */
    note: string | null;
  };
}

export interface MicroDegreeResult {
  mdId: string;
  earned: CreditPair;
  /** micro_degrees.csv 에 필요 학점 열이 없다. 늘 null */
  required: null;
  needsApplication: boolean;
}

export interface GraduationProgress {
  /** 총학점 요건이 없으면 null. 두 값 모두 0~1 */
  graduationCredits: { completedRatio: number; plannedRatio: number } | null;
  /** 비교과 포인트 데이터가 없다. 늘 null */
  nonCurricularPoints: null;
  /** 모든 종류의 로드맵 항목. done = completed 가 true 인 항목 수 */
  roadmapItems: { done: number; total: number };
}

export interface GraduationResult {
  requirements: RequirementResult[];
  /** 학기 최대 학점 데이터가 없어 졸업 위험("risk")은 계산하지 않는다. 늘 false */
  riskComputed: false;
  microDegrees: MicroDegreeResult[];
  progress: GraduationProgress;
  /** 판정에 쓴 T-005 결과. 화면이 다시 세지 않게 같이 돌려준다 */
  credits: CreditSummary;
  /** 학생에게 보여 줄 짧은 안내. 쉬운 말로 */
  notes: string[];
}

export interface JudgeGraduationInput {
  roadmap: Roadmap;
  /** 기본 정보(S01)의 입학년도. 아직 입력하지 않았으면 null */
  admissionYear: number | null;
  rules: RuleData;
}

type CreditRequirement = Exclude<Requirement, { type: "비학점" }>;
const categories: readonly CourseCategory[] = ["전기", "전필", "전선"];
const typeOrder: Record<CreditRequirementType, number> = { 총학점: 0, 전공: 1, 교양: 2, 비교과: 3 };
const statusOrder: Record<GraduationStatus, number> = { met: 0, planned: 1, short: 2 };
const roundCredits = (value: number) => Math.round(value * 100) / 100;

function selectRequirements(input: JudgeGraduationInput): CreditRequirement[] {
  const { admissionYear, roadmap, rules } = input;
  if (admissionYear === null) return [];
  const trackOrder = (trackId: string) => trackId === "ALL" ? 0 : trackId === roadmap.track1Id ? 1 : 2;
  // filter가 만든 새 배열만 정렬한다. 동률이면 CSV의 원래 순서를 유지한다.
  return rules.requirements
    .filter((row): row is CreditRequirement => row.type !== "비학점"
      && row.applies_from <= admissionYear
      && (row.applies_until === undefined || admissionYear <= row.applies_until)
      && (row.applies_track === "ALL" || row.applies_track === roadmap.track1Id
        || (roadmap.track2Id !== null && row.applies_track === roadmap.track2Id)))
    .sort((a, b) => typeOrder[a.type] - typeOrder[b.type]
      || trackOrder(a.applies_track) - trackOrder(b.applies_track));
}

function judgeStatus(earned: CreditPair, required: number): GraduationStatus {
  if (earned.completed >= required) return "met";
  return earned.withPlanned >= required ? "planned" : "short";
}

function trackCredits(track: CreditSummary["track1"]): CreditPair {
  return {
    completed: roundCredits(categories.reduce((sum, category) => sum + track.byCategory[category].completed, 0)),
    withPlanned: roundCredits(categories.reduce((sum, category) => sum + track.byCategory[category].withPlanned, 0)),
  };
}

function judgeRequirement(row: CreditRequirement, credits: CreditSummary, rules: RuleData): RequirementResult {
  let earned: CreditPair | null = null;
  let explanation: string | null = null;
  if (row.type === "총학점") earned = credits.total;
  if (row.type === "전공") {
    const tracks = [credits.track1, ...(credits.track2 === null ? [] : [credits.track2])]
      .filter((track) => row.applies_track === "ALL" || track.trackId === row.applies_track);
    const missing = tracks.find((track) => !track.hasData);
    const trackName = (trackId: string) => rules.tracks.find((track) => track.track_id === trackId)?.name ?? trackId;
    if (missing) {
      explanation = `${trackName(missing.trackId)} 교육과정 데이터가 없어 판정하지 않았어요`;
    } else {
      const candidates = tracks.map((track) => ({ trackId: track.trackId, earned: trackCredits(track) }));
      candidates.sort((a, b) => statusOrder[judgeStatus(b.earned, row.value)] - statusOrder[judgeStatus(a.earned, row.value)]
        || a.earned.withPlanned - b.earned.withPlanned || a.earned.completed - b.earned.completed);
      const selected = candidates[0];
      if (selected) {
        earned = selected.earned;
        if (row.applies_track === "ALL") explanation = `판정 기준: ${trackName(selected.trackId)}`;
      }
    }
  }
  const note = [row.note, explanation].filter((text) => text !== undefined && text !== null && text !== "").join(" · ");
  return {
    ruleId: row.rule_id,
    type: row.type,
    required: row.value,
    earned,
    status: earned === null ? null : judgeStatus(earned, row.value),
    shortBy: earned === null ? null : roundCredits(Math.max(0, row.value - earned.withPlanned)),
    fillCategories: row.type === "총학점" || row.type === "전공" ? [...categories] : [],
    basis: { source: row.source, asOf: row.as_of, note: note || null },
  };
}

function summarizeMicroDegrees(roadmap: Roadmap, rules: RuleData, credits: CreditSummary): MicroDegreeResult[] {
  const normalizeName = (name: string) => name.trim().replace(/\s+/g, " ");
  const groups = new Map<string, { names: Set<string>; needsApplication: boolean }>();
  for (const row of rules.micro_degrees) {
    let group = groups.get(row.md_id);
    if (!group) {
      group = { names: new Set<string>(), needsApplication: row.needs_application };
      groups.set(row.md_id, group);
    }
    group.names.add(normalizeName(row.course_name));
  }
  const namesByItemId = new Map(roadmap.items.flatMap((item) => {
    if (item.kind === "course") return [[item.id, normalizeName(item.courseName)] as const];
    if (item.kind === "otherCourse") return [[item.id, normalizeName(item.name)] as const];
    return [];
  }));
  return Array.from(groups, ([mdId, group]) => {
    const earned: CreditPair = { completed: 0, withPlanned: 0 };
    for (const item of credits.items) {
      const name = namesByItemId.get(item.itemId);
      if (name === undefined || !group.names.has(name)) continue;
      earned.withPlanned += item.credits;
      if (item.completed) earned.completed += item.credits;
    }
    return {
      mdId,
      earned: { completed: roundCredits(earned.completed), withPlanned: roundCredits(earned.withPlanned) },
      required: null,
      needsApplication: group.needsApplication,
    };
  });
}

export function judgeGraduation(input: JudgeGraduationInput): GraduationResult {
  const credits = summarizeCredits(input.roadmap, input.rules.courses);
  const rows = selectRequirements(input);
  const requirements = rows.map((row) => judgeRequirement(row, credits, input.rules));
  const notes: string[] = [];
  if (input.admissionYear === null) {
    notes.push("입학년도가 없어 졸업요건을 고르지 못했어요. 기본 정보에서 입학년도를 넣어 주세요");
  } else if (rows.length === 0) {
    notes.push("이 입학년도와 트랙에 맞는 졸업요건 데이터가 아직 없어요");
  }
  const totalRows = rows.filter((row) => row.type === "총학점");
  let graduationCredits: GraduationProgress["graduationCredits"] = null;
  if (totalRows.length > 0) {
    const required = Math.max(...totalRows.map((row) => row.value));
    graduationCredits = {
      completedRatio: required === 0 ? 1 : Math.min(1, credits.total.completed / required),
      plannedRatio: required === 0 ? 1 : Math.min(1, credits.total.withPlanned / required),
    };
    if (totalRows.length > 1) notes.push("총학점 기준이 여러 개라 가장 큰 값으로 계산했어요");
  }
  return {
    requirements,
    riskComputed: false,
    microDegrees: summarizeMicroDegrees(input.roadmap, input.rules, credits),
    progress: {
      graduationCredits,
      nonCurricularPoints: null,
      roadmapItems: {
        done: input.roadmap.items.filter((item) => item.completed === true).length,
        total: input.roadmap.items.length,
      },
    },
    credits,
    notes,
  };
}
