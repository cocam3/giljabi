import type { Course } from "@/lib/data/schemas";
import type { Roadmap, RoadmapItem } from "@/lib/roadmap/schema";
import { TERM_ORDER, type TermKey } from "@/lib/roadmap/terms";

/** 교육과정 데이터의 이수구분. courses.csv category 와 같다. */
export type CourseCategory = Course["category"]; // "전기" | "전필" | "전선"

/**
 * 학점 두 가지.
 * - completed: 완료 체크한 항목만
 * - withPlanned: 완료 + 아직 안 한 계획 모두 (S21·S22의 '계획 포함')
 * 늘 completed <= withPlanned 이다.
 */
export interface CreditPair {
  completed: number;
  withPlanned: number;
}

/** 트랙 하나의 이수구분별 합계. 두 트랙 사이 중복 인정은 계산하지 않는다 (SCREENS S22). */
export interface TrackCreditSummary {
  trackId: string;
  /** courses.csv 에 이 트랙 행이 하나라도 있는지. false 면 화면은 '아직 데이터가 없어요' */
  hasData: boolean;
  byCategory: Record<CourseCategory, CreditPair>;
}

/**
 * 항목 하나의 학점을 어디서 가져왔는지.
 * - data: courses.csv 에서 찾은 학점
 * - snapshot: courses.csv 에서 못 찾아 항목에 저장된 사본 학점을 씀 (needsCheck 에도 들어감)
 * - entered: 기타 과목. 학생이 직접 입력한 학점
 */
export type ItemCreditSource = "data" | "snapshot" | "entered";

/** 학점이 있는 항목(교과·기타 과목) 하나의 계산 근거. 화면의 '확인 필요' 표시와 T-007 근거에 쓴다. */
export interface ItemCredit {
  itemId: string;
  kind: "course" | "otherCourse";
  term: TermKey;
  completed: boolean;
  /** 총 학점·학기 합계에 넣은 학점. 중복 항목이면 0 */
  credits: number;
  creditSource: ItemCreditSource;
  /** 1트랙 교육과정에서의 이수구분. 없으면 null (기타 과목은 늘 null) */
  track1Category: CourseCategory | null;
  /** 2트랙 교육과정에서의 이수구분. 2트랙이 없거나 교육과정에 없으면 null */
  track2Category: CourseCategory | null;
  /** 같은 과목 코드 항목이 앞에 이미 있으면 그 항목 id. 이 항목은 세지 않는다 */
  duplicateOf: string | null;
}

export interface CreditSummary {
  /** 졸업 총 학점용. 교과 + 기타 과목, 과목마다 한 번만 */
  total: CreditPair;
  /** 기타 과목만. total 에는 들어가고 트랙 이수구분에는 안 들어간다 (확정 10) */
  otherCourses: CreditPair;
  track1: TrackCreditSummary;
  /** 로드맵의 track2Id 가 null 이면 null */
  track2: TrackCreditSummary | null;
  /** 학기 칸 16개(TERM_ORDER) 모두 키가 있다. 항목이 없는 칸은 0 */
  byTerm: Record<TermKey, CreditPair>;
  /** 로드맵 items 순서 그대로. 교과·기타 과목만 (비교과·학사제도·교외활동은 학점이 없어 뺀다) */
  items: ItemCredit[];
  /** 1·2트랙 어느 교육과정에도 없는 교과. 화면은 '확인 필요' 표시 (S20 복사 뒤 트랙 변경 등) */
  needsCheck: { itemId: string; courseCode: string }[];
  /** 1·2트랙 교육과정에 모두 있는 교과와 학점을 센 트랙. 중복 인정 규정 데이터가 없어 한 트랙에만 센다. */
  sharedCourses: { itemId: string; courseCode: string; countedIn: "track1" | "track2" }[];
  /** courses.csv 쪽 문제. 같은 트랙·과목 코드 행이 여러 개인데 이수구분이나 학점이 다를 때 */
  dataIssues: { trackId: string; courseCode: string; message: string }[];
}

const categories: readonly CourseCategory[] = ["전기", "전필", "전선"];
const roundCredits = (value: number) => Math.round(value * 100) / 100;

function emptyPair(): CreditPair {
  return { completed: 0, withPlanned: 0 };
}

function emptyCategoryTotals(): Record<CourseCategory, CreditPair> {
  return { 전기: emptyPair(), 전필: emptyPair(), 전선: emptyPair() };
}

function add(pair: CreditPair, credits: number, completed: boolean): void {
  pair.withPlanned += credits;
  if (completed) pair.completed += credits;
}

function courseRows(courses: readonly Course[], trackId: string, courseCode: string): Course[] {
  return courses.filter((course) => course.track_id === trackId && course.course_code === courseCode);
}

function firstRow(rows: readonly Course[]): Course | undefined {
  return rows[0];
}

function roadmapCourseOrder(items: readonly RoadmapItem[]): Map<string, string> {
  const sorted = items
    .map((item, index) => ({ item, index }))
    .filter((entry): entry is { item: Extract<RoadmapItem, { kind: "course" }>; index: number } => entry.item.kind === "course")
    .sort((a, b) => TERM_ORDER.indexOf(a.item.term) - TERM_ORDER.indexOf(b.item.term) || a.index - b.index);
  const firstByCode = new Map<string, string>();
  for (const { item } of sorted) {
    if (!firstByCode.has(item.courseCode)) firstByCode.set(item.courseCode, item.id);
  }
  return firstByCode;
}

function courseMetadata(
  item: Extract<RoadmapItem, { kind: "course" }>,
  roadmap: Roadmap,
  courses: readonly Course[],
) {
  const track1Rows = courseRows(courses, roadmap.track1Id, item.courseCode);
  const track2Rows = roadmap.track2Id === null ? [] : courseRows(courses, roadmap.track2Id, item.courseCode);
  const track1Row = firstRow(track1Rows);
  const track2Row = firstRow(track2Rows);
  const selectedRow = [
    firstRow(courseRows(courses, item.trackId, item.courseCode)),
    track1Row,
    track2Row,
  ].find((row) => row !== undefined);
  return {
    track1Rows,
    track2Rows,
    track1Row,
    track2Row,
    credits: selectedRow?.credits ?? item.credits,
    creditSource: selectedRow ? "data" as const : "snapshot" as const,
  };
}

export function summarizeCredits(roadmap: Roadmap, courses: readonly Course[]): CreditSummary {
  const total = emptyPair();
  const otherCourses = emptyPair();
  const byTerm = Object.fromEntries(TERM_ORDER.map((term) => [term, emptyPair()])) as Record<TermKey, CreditPair>;
  const track1Totals = emptyCategoryTotals();
  const track2Totals = emptyCategoryTotals();
  const track1HasData = courses.some((course) => course.track_id === roadmap.track1Id);
  const track2HasData = roadmap.track2Id !== null && courses.some((course) => course.track_id === roadmap.track2Id);
  const items: ItemCredit[] = [];
  const needsCheck: CreditSummary["needsCheck"] = [];
  const sharedCourses: CreditSummary["sharedCourses"] = [];
  const dataIssues: CreditSummary["dataIssues"] = [];
  const issueKeys = new Set<string>();
  const firstRoadmapItemByCode = roadmapCourseOrder(roadmap.items);
  const countedCourseByCode = new Map(
    roadmap.items
      .filter((item): item is Extract<RoadmapItem, { kind: "course" }> => item.kind === "course")
      .filter((item) => firstRoadmapItemByCode.get(item.courseCode) === item.id)
      .map((item) => [item.courseCode, courseMetadata(item, roadmap, courses)]),
  );

  for (const item of roadmap.items) {
    if (item.kind !== "course" && item.kind !== "otherCourse") continue;
    if (item.kind === "otherCourse") {
      add(total, item.credits, item.completed);
      add(otherCourses, item.credits, item.completed);
      add(byTerm[item.term], item.credits, item.completed);
      items.push({
        itemId: item.id,
        kind: "otherCourse",
        term: item.term,
        completed: item.completed,
        credits: item.credits,
        creditSource: "entered",
        track1Category: null,
        track2Category: null,
        duplicateOf: null,
      });
      continue;
    }

    const duplicateOf = firstRoadmapItemByCode.get(item.courseCode) === item.id
      ? null
      : firstRoadmapItemByCode.get(item.courseCode) ?? null;
    const countedMetadata = countedCourseByCode.get(item.courseCode);
    if (!countedMetadata) continue;
    const { track1Rows, track2Rows, track1Row, track2Row, credits, creditSource } = countedMetadata;

    if (!duplicateOf) {
      add(total, credits, item.completed);
      add(byTerm[item.term], credits, item.completed);
      const shared = track1Row !== undefined && track2Row !== undefined;
      const countedIn = item.countsFor ?? "track1";
      if (track1Row && (!shared || countedIn === "track1")) add(track1Totals[track1Row.category], track1Row.credits, item.completed);
      if (track2Row && (!shared || countedIn === "track2")) add(track2Totals[track2Row.category], track2Row.credits, item.completed);

      if (!track1Row && !track2Row) needsCheck.push({ itemId: item.id, courseCode: item.courseCode });
      if (shared) sharedCourses.push({ itemId: item.id, courseCode: item.courseCode, countedIn });
    }

    for (const [trackId, rows] of [[roadmap.track1Id, track1Rows], ...(roadmap.track2Id === null ? [] : [[roadmap.track2Id, track2Rows]])] as [string, Course[]][]) {
      if (rows.length < 2) continue;
      const first = rows[0];
      const conflicting = rows.some((row) => row.category !== first.category || row.credits !== first.credits);
      const key = `${trackId}\u0000${item.courseCode}`;
      if (conflicting && !issueKeys.has(key)) {
        issueKeys.add(key);
        dataIssues.push({ trackId, courseCode: item.courseCode, message: "같은 트랙·과목 코드의 이수구분 또는 학점이 다른 행이 있습니다. 첫 번째 행을 사용했습니다." });
      }
    }

    items.push({
      itemId: item.id,
      kind: "course",
      term: item.term,
      completed: item.completed,
      credits: duplicateOf ? 0 : credits,
      creditSource,
      track1Category: track1Row?.category ?? null,
      track2Category: track2Row?.category ?? null,
      duplicateOf,
    });
  }

  const finalizePair = (pair: CreditPair): CreditPair => ({
    completed: roundCredits(pair.completed),
    withPlanned: roundCredits(pair.withPlanned),
  });
  const finalizeCategories = (totals: Record<CourseCategory, CreditPair>) => Object.fromEntries(
    categories.map((category) => [category, finalizePair(totals[category])]),
  ) as Record<CourseCategory, CreditPair>;

  return {
    total: finalizePair(total),
    otherCourses: finalizePair(otherCourses),
    track1: { trackId: roadmap.track1Id, hasData: track1HasData, byCategory: finalizeCategories(track1Totals) },
    track2: roadmap.track2Id === null ? null : {
      trackId: roadmap.track2Id,
      hasData: track2HasData,
      byCategory: finalizeCategories(track2Totals),
    },
    byTerm: Object.fromEntries(TERM_ORDER.map((term) => [term, finalizePair(byTerm[term])])) as Record<TermKey, CreditPair>,
    items,
    needsCheck,
    sharedCourses,
    dataIssues,
  };
}
