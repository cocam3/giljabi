import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/data/schemas";
import { summarizeCredits, type CreditPair, type CreditSummary } from "@/lib/rules/credits";
import { roadmapSchema, storedDataSchema, type Roadmap } from "@/lib/roadmap/schema";
import { TERM_ORDER, type TermKey } from "@/lib/roadmap/terms";

const T1 = "FAKE-CR-T1";
const T2 = "FAKE-CR-T2";
const T3 = "FAKE-CR-T3";
const fixedDate = "2026-01-01T00:00:00.000Z";

function course(trackId: string, code: string, credits: number, category: Course["category"] = "전선", year: Course["year"] = 1): Course {
  return {
    track_id: trackId,
    course_code: code,
    course_name: `FAKE-${code}`,
    credits,
    category,
    year,
    semester: 1,
    source: "https://example.test/fake",
    as_of: "2026-01-01",
  };
}

function roadmap(items: Roadmap["items"] = [], track2Id: string | null = null, showSeasonal = false): Roadmap {
  return roadmapSchema.parse({
    id: "FAKE-ROADMAP",
    name: "FAKE roadmap",
    track1Id: T1,
    track2Id,
    career: "",
    showSeasonal,
    items,
    fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })),
    isPublic: false,
    createdAt: fixedDate,
    updatedAt: fixedDate,
  });
}

function courseItem(id: string, code: string, credits: number, term: TermKey, trackId = T1, completed = false) {
  return { id, kind: "course" as const, courseCode: code, courseName: `FAKE-${code}`, credits, term, trackId, completed };
}

function assertCreditInvariant(summary: CreditSummary): void {
  const pairs: CreditPair[] = [summary.total, summary.otherCourses, ...Object.values(summary.byTerm)];
  for (const track of [summary.track1, summary.track2]) {
    if (track) pairs.push(...Object.values(track.byCategory));
  }
  for (const pair of pairs) expect(pair.completed).toBeLessThanOrEqual(pair.withPlanned);
}

describe("summarizeCredits", () => {
  it("기본 합계에서 완료와 계획을 분리한다", () => {
    const plan = roadmap([
      courseItem("a", "FAKE-CR101", 99, "1-1", T1, true),
      courseItem("b", "FAKE-CR102", 99, "1-2"),
      courseItem("c", "FAKE-CR103", 99, "2-1"),
    ]);
    const result = summarizeCredits(plan, [
      course(T1, "FAKE-CR101", 3, "전기"),
      course(T1, "FAKE-CR102", 3, "전필"),
      course(T1, "FAKE-CR103", 2, "전선"),
    ]);
    expect(result.track1.byCategory["전기"]).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.track1.byCategory["전필"]).toEqual({ completed: 0, withPlanned: 3 });
    expect(result.total).toEqual({ completed: 3, withPlanned: 8 });
    assertCreditInvariant(result);
  });

  it("빈 로드맵은 모든 합계가 0이고 16개 학기 키를 가진다", () => {
    const result = summarizeCredits(roadmap(), []);
    expect(result.total).toEqual({ completed: 0, withPlanned: 0 });
    expect(Object.keys(result.byTerm)).toHaveLength(16);
    expect(Object.keys(result.byTerm)).toEqual(TERM_ORDER);
    expect(result.items).toEqual([]);
    expect(result.needsCheck).toEqual([]);
    expect(result.sharedCourses).toEqual([]);
    expect(result.dataIssues).toEqual([]);
    assertCreditInvariant(result);
  });

  it("기타 과목은 총계와 학기에만 들어가고 직접 입력 학점으로 표시한다", () => {
    const plan = roadmap([{ id: "other", kind: "otherCourse", name: "FAKE other", credits: 2, term: "1-1", completed: true }]);
    const result = summarizeCredits(plan, []);
    expect(result.total).toEqual({ completed: 2, withPlanned: 2 });
    expect(result.otherCourses).toEqual({ completed: 2, withPlanned: 2 });
    expect(result.byTerm["1-1"]).toEqual({ completed: 2, withPlanned: 2 });
    expect(result.track1.byCategory).toEqual({ 전기: { completed: 0, withPlanned: 0 }, 전필: { completed: 0, withPlanned: 0 }, 전선: { completed: 0, withPlanned: 0 } });
    expect(result.items[0].creditSource).toBe("entered");
    assertCreditInvariant(result);
  });

  it("학점 없는 항목만 있으면 합계 0이고 항목 근거에 포함하지 않는다", () => {
    const plan = roadmap([
      { id: "extra", kind: "extracurricular", name: "FAKE extra", term: "1-1", completed: true },
      { id: "academic", kind: "academic", name: "FAKE academic", term: "1-2", completed: false },
      { id: "external", kind: "external", category: "기타", name: "FAKE external", term: "2-1", completed: false },
    ]);
    const result = summarizeCredits(plan, []);
    expect(result.total).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.items).toEqual([]);
    assertCreditInvariant(result);
  });

  it("2트랙이 없으면 결과도 null이다", () => {
    expect(summarizeCredits(roadmap(), []).track2).toBeNull();
  });

  it("countsFor가 없는 옛 항목의 공유 과목은 1트랙에만 세고 총계는 한 번만 더한다", () => {
    const result = summarizeCredits(roadmap([courseItem("shared", "FAKE-CR101", 3, "1-1")], T2), [
      course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선"),
    ]);
    expect(result.track1.byCategory["전필"].withPlanned).toBe(3);
    expect(result.track2?.byCategory["전선"]).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.total.withPlanned).toBe(3);
    expect(result.sharedCourses).toEqual([{ itemId: "shared", courseCode: "FAKE-CR101", countedIn: "track1" }]);
    assertCreditInvariant(result);
  });

  it.each(["track1", "track2"] as const)("공유 과목의 완료·계획 학점을 countsFor: %s에만 센다", (countsFor) => {
    const result = summarizeCredits(roadmap([
      { ...courseItem("shared", "FAKE-CR101", 99, "1-1", T1, true), countsFor },
    ], T2), [course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선")]);

    expect(result.track1.byCategory["전필"]).toEqual(countsFor === "track1"
      ? { completed: 3, withPlanned: 3 } : { completed: 0, withPlanned: 0 });
    expect(result.track2?.byCategory["전선"]).toEqual(countsFor === "track2"
      ? { completed: 2, withPlanned: 2 } : { completed: 0, withPlanned: 0 });
    expect(result.total).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.byTerm["1-1"]).toEqual(result.total);
    expect(result.sharedCourses).toEqual([{ itemId: "shared", courseCode: "FAKE-CR101", countedIn: countsFor }]);
    assertCreditInvariant(result);
  });

  it("1트랙 권장 과목만 채우면 공유 과목이 2트랙 전공 계획 학점에 들어가지 않는다", () => {
    const result = summarizeCredits(roadmap([
      courseItem("a", "FAKE-SHARED-A", 99, "1-1"),
      courseItem("b", "FAKE-SHARED-B", 99, "1-2"),
      courseItem("c", "FAKE-T1-ONLY", 99, "2-1"),
    ], T2), [
      course(T1, "FAKE-SHARED-A", 3, "전기"), course(T2, "FAKE-SHARED-A", 3, "전선"),
      course(T1, "FAKE-SHARED-B", 2, "전필"), course(T2, "FAKE-SHARED-B", 2, "전필"),
      course(T1, "FAKE-T1-ONLY", 4), course(T2, "FAKE-T2-ONLY", 5),
    ]);

    expect(result.total).toEqual({ completed: 0, withPlanned: 9 });
    expect(result.track1.byCategory).toEqual({
      전기: { completed: 0, withPlanned: 3 },
      전필: { completed: 0, withPlanned: 2 },
      전선: { completed: 0, withPlanned: 4 },
    });
    expect(result.track2?.hasData).toBe(true);
    expect(Object.values(result.track2!.byCategory).map((pair) => pair.withPlanned)).toEqual([0, 0, 0]);
    expect(result.sharedCourses.map((item) => item.countedIn)).toEqual(["track1", "track1"]);
    assertCreditInvariant(result);
  });

  it("공유 과목만 있어도 과목마다 선택한 트랙과 완료 여부를 구분한다", () => {
    const result = summarizeCredits(roadmap([
      courseItem("done", "FAKE-SHARED-A", 99, "1-1", T1, true),
      { ...courseItem("planned", "FAKE-SHARED-B", 99, "1-2"), countsFor: "track2" },
    ], T2), [
      course(T1, "FAKE-SHARED-A", 3, "전필"), course(T2, "FAKE-SHARED-A", 3, "전선"),
      course(T1, "FAKE-SHARED-B", 2, "전선"), course(T2, "FAKE-SHARED-B", 2, "전필"),
    ]);

    expect(result.total).toEqual({ completed: 3, withPlanned: 5 });
    expect(result.track1.byCategory["전필"]).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.track1.byCategory["전선"]).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.track2?.byCategory["전필"]).toEqual({ completed: 0, withPlanned: 2 });
    expect(result.track2?.byCategory["전선"]).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.sharedCourses).toEqual([
      { itemId: "done", courseCode: "FAKE-SHARED-A", countedIn: "track1" },
      { itemId: "planned", courseCode: "FAKE-SHARED-B", countedIn: "track2" },
    ]);
    assertCreditInvariant(result);
  });

  it("공유 과목이 없으면 countsFor와 관계없이 교육과정이 있는 트랙에 센다", () => {
    const result = summarizeCredits(roadmap([
      { ...courseItem("t1", "FAKE-T1-ONLY", 99, "1-1", T1, true), countsFor: "track2" },
      { ...courseItem("t2", "FAKE-T2-ONLY", 99, "1-2", T2), countsFor: "track1" },
      { id: "other", kind: "otherCourse", name: "FAKE other", credits: 1, term: "1-1", completed: true },
    ], T2), [course(T1, "FAKE-T1-ONLY", 3, "전필"), course(T2, "FAKE-T2-ONLY", 2, "전선")]);

    expect(result.sharedCourses).toEqual([]);
    expect(result.track1.byCategory["전필"]).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.track2?.byCategory["전선"]).toEqual({ completed: 0, withPlanned: 2 });
    expect(result.otherCourses).toEqual({ completed: 1, withPlanned: 1 });
    expect(result.total).toEqual({ completed: 4, withPlanned: 6 });
    expect(result.byTerm["1-1"]).toEqual({ completed: 4, withPlanned: 4 });
    assertCreditInvariant(result);
  });

  it("2트랙이 미정이면 countsFor가 track2여도 1트랙 과목을 그대로 센다", () => {
    const result = summarizeCredits(roadmap([
      { ...courseItem("one", "FAKE-CR101", 99, "1-1", T1, true), countsFor: "track2" },
    ]), [course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선")]);

    expect(result.track2).toBeNull();
    expect(result.sharedCourses).toEqual([]);
    expect(result.track1.byCategory["전필"]).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.total).toEqual({ completed: 3, withPlanned: 3 });
    assertCreditInvariant(result);
  });

  it("옛 항목 트랙의 학점 출처와 needsCheck를 독립해서 판단한다", () => {
    const result = summarizeCredits(roadmap([courseItem("old", "FAKE-CR101", 9, "1-1", T3)], T2), [course(T3, "FAKE-CR101", 4)]);
    expect(result.track1.byCategory["전선"].withPlanned).toBe(0);
    expect(result.track2?.byCategory["전선"].withPlanned).toBe(0);
    expect(result.total.withPlanned).toBe(4);
    expect(result.items[0].creditSource).toBe("data");
    expect(result.needsCheck).toEqual([{ itemId: "old", courseCode: "FAKE-CR101" }]);
    assertCreditInvariant(result);
  });

  it("어느 교육과정에도 없는 과목은 사본 학점과 needsCheck를 남긴다", () => {
    const result = summarizeCredits(roadmap([courseItem("missing", "FAKE-CR404", 5, "1-1")], T2), []);
    expect(result.total.withPlanned).toBe(5);
    expect(result.items[0].creditSource).toBe("snapshot");
    expect(result.needsCheck).toEqual([{ itemId: "missing", courseCode: "FAKE-CR404" }]);
    expect(result.track1.hasData).toBe(false);
    expect(result.track2?.hasData).toBe(false);
    assertCreditInvariant(result);
  });

  it("총 학점 출처는 항목 트랙, 1트랙, 2트랙 순이며 선택한 트랙 합계 학점은 그 행을 쓴다", () => {
    const result = summarizeCredits(roadmap([courseItem("p", "FAKE-CR101", 99, "1-1", T2)], T2), [
      course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선"),
    ]);
    expect(result.total.withPlanned).toBe(2);
    expect(result.track1.byCategory["전필"].withPlanned).toBe(3);
    expect(result.track2?.byCategory["전선"].withPlanned).toBe(0);
    assertCreditInvariant(result);
  });

  it("사본 학점보다 교육과정 학점을 우선한다", () => {
    const result = summarizeCredits(roadmap([courseItem("p", "FAKE-CR101", 3, "1-1")]), [course(T1, "FAKE-CR101", 2)]);
    expect(result.items[0].credits).toBe(2);
    expect(result.items[0].creditSource).toBe("data");
    assertCreditInvariant(result);
  });

  it("중복 교육과정 행은 첫 행을 쓰고 충돌할 때만 문제를 알린다", () => {
    const result = summarizeCredits(roadmap([courseItem("p", "FAKE-CR101", 8, "1-1")]), [
      course(T1, "FAKE-CR101", 3, "전기"), course(T1, "FAKE-CR101", 4, "전필"),
    ]);
    expect(result.total.withPlanned).toBe(3);
    expect(result.dataIssues).toHaveLength(1);
    const same = summarizeCredits(roadmap([courseItem("p", "FAKE-CR101", 8, "1-1")]), [
      course(T1, "FAKE-CR101", 3, "전기", 1), course(T1, "FAKE-CR101", 3, "전기", 2),
    ]);
    expect(same.dataIssues).toEqual([]);
    assertCreditInvariant(result);
    assertCreditInvariant(same);
  });

  it("로드맵 중복 교과는 가장 이른 학기만 세고 원래 순서로 근거를 돌려준다", () => {
    const plan = roadmap([
      courseItem("later", "FAKE-CR101", 8, "2-1", T3),
      courseItem("earlier", "FAKE-CR101", 9, "1-1"),
    ], T2);
    const result = summarizeCredits(plan, [course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선")]);
    expect(result.total.withPlanned).toBe(3);
    expect(result.items[0]).toMatchObject({ itemId: "later", credits: 0, creditSource: "data", duplicateOf: "earlier", track1Category: "전필", track2Category: "전선" });
    expect(result.items[1]).toMatchObject({ itemId: "earlier", credits: 3, duplicateOf: null });
    expect(result.sharedCourses).toEqual([{ itemId: "earlier", courseCode: "FAKE-CR101", countedIn: "track1" }]);
    expect(result.track1.byCategory["전필"].withPlanned).toBe(3);
    expect(result.track2?.byCategory["전선"].withPlanned).toBe(0);
    expect(result.needsCheck).toEqual([]);
    assertCreditInvariant(result);
  });

  it.each([false, true])("중복 공유 과목은 가장 이른 항목의 countsFor만 따른다 (같은 학기: %s)", (sameTerm) => {
    const plan = roadmap([
      { ...courseItem("counted", "FAKE-CR101", 99, "1-1", T1, true), countsFor: "track2" },
      { ...courseItem("duplicate", "FAKE-CR101", 99, sameTerm ? "1-1" : "2-1"), countsFor: "track1" },
    ], T2);
    if (!sameTerm) plan.items.reverse();
    const result = summarizeCredits(plan, [course(T1, "FAKE-CR101", 3, "전필"), course(T2, "FAKE-CR101", 2, "전선")]);

    expect(result.total).toEqual({ completed: 3, withPlanned: 3 });
    expect(result.byTerm["1-1"]).toEqual(result.total);
    expect(result.byTerm["2-1"]).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.track1.byCategory["전필"]).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.track2?.byCategory["전선"]).toEqual({ completed: 2, withPlanned: 2 });
    expect(result.sharedCourses).toEqual([{ itemId: "counted", courseCode: "FAKE-CR101", countedIn: "track2" }]);
    expect(result.items.find((item) => item.itemId === "duplicate")).toMatchObject({ credits: 0, duplicateOf: "counted" });
    assertCreditInvariant(result);
  });

  it("표시 설정과 무관하게 계절 학기 학점을 센다", () => {
    const result = summarizeCredits(roadmap([courseItem("season", "FAKE-CR101", 99, "1-S")], null, false), [course(T1, "FAKE-CR101", 3)]);
    expect(result.byTerm["1-S"].withPlanned).toBe(3);
    expect(result.total.withPlanned).toBe(3);
    assertCreditInvariant(result);
  });

  it("소수 학점 합계를 소수 둘째 자리까지 반올림한다", () => {
    const result = summarizeCredits(roadmap([
      courseItem("a", "FAKE-CR101", 0.1, "1-1"), courseItem("b", "FAKE-CR102", 0.2, "1-2"),
    ]), [course(T1, "FAKE-CR101", 0.1), course(T1, "FAKE-CR102", 0.2)]);
    expect(result.total.withPlanned).toBe(0.3);
    assertCreditInvariant(result);
  });

  it("교육과정에 과목이 없어도 예외 없이 확인 필요로 분류한다", () => {
    const result = summarizeCredits(roadmap([courseItem("unknown", "FAKE-CR404", 1, "1-1")]), []);
    expect(result.needsCheck).toEqual([{ itemId: "unknown", courseCode: "FAKE-CR404" }]);
    expect(result.track1.hasData).toBe(false);
    assertCreditInvariant(result);
  });

  it("입력을 바꾸지 않고 같은 입력에 같은 결과를 낸다", () => {
    const plan = roadmap([courseItem("p", "FAKE-CR101", 3, "1-1", T1, true)]);
    const rows = [course(T1, "FAKE-CR101", 3, "전기")];
    Object.freeze(plan.items[0]);
    Object.freeze(plan.items);
    Object.freeze(plan);
    Object.freeze(rows[0]);
    Object.freeze(rows);
    const first = summarizeCredits(plan, rows);
    expect(summarizeCredits(plan, rows)).toEqual(first);
    assertCreditInvariant(first);
  });
});

describe("countsFor 저장 형식", () => {
  it.each([undefined, "track1", "track2"] as const)("버전 1 저장값에서 countsFor: %s를 읽는다", (countsFor) => {
    const item = courseItem("shared", "FAKE-CR101", 3, "1-1");
    const plan = roadmap([{ ...item, ...(countsFor === undefined ? {} : { countsFor }) }], T2);
    const stored = storedDataSchema.parse(JSON.parse(JSON.stringify({
      version: 1, profile: null, roadmaps: [plan], primaryRoadmapId: plan.id, nonCreditChecks: {},
    })));

    expect(stored.version).toBe(1);
    expect(stored.roadmaps[0].items[0]).toEqual({ ...item, ...(countsFor === undefined ? {} : { countsFor }) });
    const result = summarizeCredits(stored.roadmaps[0], [course(T1, "FAKE-CR101", 3), course(T2, "FAKE-CR101", 3)]);
    expect(result.sharedCourses[0].countedIn).toBe(countsFor ?? "track1");
  });

  it.each(["both", "", null, 1])("잘못된 countsFor: %s는 거부한다", (countsFor) => {
    const plan = roadmap([courseItem("shared", "FAKE-CR101", 3, "1-1")], T2);
    expect(roadmapSchema.safeParse({ ...plan, items: [{ ...plan.items[0], countsFor }] }).success).toBe(false);
  });
});
