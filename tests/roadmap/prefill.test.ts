import { describe, expect, it } from "vitest";
import type { Course } from "../../lib/data/schemas";
import { createRoadmap, addItem, type Roadmap } from "../../lib/roadmap";
import { findPrefillText, prefillCreditNote, prefillRecommendedCourses, recommendedCourseItems, recommendedCourseItemsForTracks } from "../../lib/roadmap/prefill";
import { MAX_ROADMAP_ITEMS } from "../../lib/roadmap/limits";
import { summarizeCredits } from "../../lib/rules/credits";
import { loadRules } from "../../lib/data/loadRules";

const courses: Course[] = [
  { track_id: "FAKE-T1", year: 2, semester: 1, category: "전선", course_code: "FAKE-C2", course_name: "가짜 둘", credits: 3, source: "https://example.com", as_of: "2026-01-01" },
  { track_id: "FAKE-T2", year: 1, semester: 1, category: "전기", course_code: "FAKE-C3", course_name: "가짜 셋", credits: 2, source: "https://example.com", as_of: "2026-01-01" },
  { track_id: "FAKE-T1", year: 1, semester: 2, category: "전필", course_code: "FAKE-C1", course_name: "가짜 하나", credits: 3, source: "https://example.com", as_of: "2026-01-01" },
  { track_id: "FAKE-T1", year: 1, semester: 2, category: "전필", course_code: "FAKE-C1", course_name: "가짜 하나 중복", credits: 3, source: "https://example.com", as_of: "2026-01-01" },
];

describe("recommendedCourseItems", () => {
  it("selects one track, converts terms, removes duplicate codes, and sorts terms", () => {
    const values = recommendedCourseItems(courses, "FAKE-T1", (() => { let id = 0; return () => `FAKE-ID-${++id}`; })());
    expect(values.map((item) => item.term)).toEqual(["1-2", "2-1"]);
    expect(values.map((item) => item.kind === "course" ? item.courseCode : "")).toEqual(["FAKE-C1", "FAKE-C2"]);
    expect(values[0]).toMatchObject({ kind: "course", courseName: "가짜 하나", trackId: "FAKE-T1", credits: 3 });
  });
  it("returns empty when the track has no courses", () => {
    expect(recommendedCourseItems(courses, "FAKE-MISSING", () => "FAKE-ID")).toEqual([]);
  });
  it("adds each returned item without duplicate failures", () => {
    const plan = createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T1", track2Id: null, career: "" }, { id: "FAKE-PLAN", now: new Date("2026-01-01T00:00:00.000Z") });
    const result = recommendedCourseItems(courses, "FAKE-T1", (() => { let id = 0; return () => `FAKE-ID-${++id}`; })()).reduce<{ roadmap: Roadmap; failures: number }>((state, item) => {
      const next = addItem(state.roadmap, item);
      return next.ok ? { ...state, roadmap: next.roadmap } : { ...state, failures: state.failures + 1 };
    }, { roadmap: plan, failures: 0 });
    expect(result.failures).toBe(0);
    expect(result.roadmap.items).toHaveLength(2);
  });
});

const makeIds = () => { let id = 0; return () => `FAKE-ID-${++id}`; };
const planFor = (track2Id: string | null = "FAKE-T2") => createRoadmap(
  { name: "가짜 두 트랙 계획", track1Id: "FAKE-T1", track2Id, career: "" },
  { id: "FAKE-PLAN", now: new Date("2026-01-01T00:00:00.000Z") },
);
const sharedCourses: Course[] = [
  { ...courses[0], track_id: "FAKE-T2", year: 1, semester: 1, course_name: "가짜 공유 둘의 다른 학기" },
  ...courses,
];

describe("recommendedCourseItemsForTracks", () => {
  it("1트랙부터 채우며 두 트랙의 과목 코드 합집합만 남긴다", () => {
    const items = recommendedCourseItemsForTracks(sharedCourses, ["FAKE-T1", "FAKE-T2"], makeIds());
    expect(items.map((item) => item.kind === "course" ? item.courseCode : "")).toEqual(["FAKE-C1", "FAKE-C2", "FAKE-C3"]);
    expect(items).toHaveLength(new Set(sharedCourses.map((course) => course.course_code)).size);
    expect(items.every((item) => !Object.hasOwn(item, "countsFor"))).toBe(true);
  });
  it("CSV에 2트랙 행이 먼저 있어도 공유 과목은 1트랙 권장 학기로 둔다", () => {
    const items = recommendedCourseItemsForTracks(sharedCourses, ["FAKE-T1", "FAKE-T2"], makeIds());
    expect(items.find((item) => item.kind === "course" && item.courseCode === "FAKE-C2"))
      .toMatchObject({ trackId: "FAKE-T1", term: "2-1", courseName: "가짜 둘" });
    const reversed = recommendedCourseItemsForTracks(sharedCourses, ["FAKE-T2", "FAKE-T1"], makeIds());
    expect(reversed.find((item) => item.kind === "course" && item.courseCode === "FAKE-C2"))
      .toMatchObject({ trackId: "FAKE-T2", term: "1-1" });
  });
  it("2트랙 미정이면 기존 한 트랙 함수와 같다", () => {
    expect(recommendedCourseItemsForTracks(courses, ["FAKE-T1", null], makeIds()))
      .toEqual(recommendedCourseItems(courses, "FAKE-T1", makeIds()));
  });
  it("빈 트랙·없는 트랙·같은 트랙을 안전하게 처리한다", () => {
    expect(recommendedCourseItemsForTracks(courses, [], makeIds())).toEqual([]);
    expect(recommendedCourseItemsForTracks(courses, [null, ""], makeIds())).toEqual([]);
    expect(recommendedCourseItemsForTracks(courses, ["FAKE-MISSING", "FAKE-T2"], makeIds()))
      .toEqual(recommendedCourseItems(courses, "FAKE-T2", makeIds()));
    expect(recommendedCourseItemsForTracks(courses, ["FAKE-T1", "FAKE-T1"], makeIds()))
      .toEqual(recommendedCourseItems(courses, "FAKE-T1", makeIds()));
  });
});

describe("prefillRecommendedCourses", () => {
  it("공통 과목을 한 번 세어 안내하고 원본을 바꾸지 않는다", () => {
    const plan = planFor();
    const result = prefillRecommendedCourses(plan, sharedCourses, makeIds());
    expect(plan.items).toEqual([]);
    expect(result.counts).toEqual({ track1: 1, track2: 1, shared: 1 });
    expect(result.message).toBe("권장 과목을 모두 넣었어요: 1트랙 1개 · 2트랙 1개 · 두 트랙 공통 1개. 공통 과목은 학점이 적은 트랙에 하나씩 나눠 셌어요(과목 메뉴에서 바꿀 수 있어요).");
    expect(result.skippedCount).toBe(0);
    expect(result.missingTrackIds).toEqual([]);
    expect(prefillRecommendedCourses(plan, sharedCourses, makeIds())).toEqual(result);
    const credits = summarizeCredits(result.roadmap, sharedCourses);
    expect(credits.sharedCourses).toEqual([{ itemId: result.roadmap.items.find((item) => item.kind === "course" && item.courseCode === "FAKE-C2")?.id, courseCode: "FAKE-C2", countedIn: "track2" }]);
    // P-15: 학기 순서로 C3(2트랙 2학점) → C1(1트랙 3학점) 다음 공통 과목 C2(3학점)는 학점이 적은 2트랙으로 간다.
    expect(credits.track1.byCategory.전필.withPlanned).toBe(3);
    expect(credits.track1.byCategory.전선.withPlanned).toBe(0);
    expect(credits.track2?.byCategory.전기.withPlanned).toBe(2);
    expect(credits.track2?.byCategory.전선.withPlanned).toBe(3);
  });
  it("기존 과목은 다시 넣거나 원래 학기를 바꾸지 않는다", () => {
    const original = prefillRecommendedCourses(planFor(), sharedCourses, makeIds()).roadmap;
    const result = prefillRecommendedCourses(original, sharedCourses, makeIds());
    expect(result.roadmap).toEqual(original);
    expect(result.counts).toEqual({ track1: 0, track2: 0, shared: 0 });
  });
  it("데이터가 없는 트랙은 지어내지 않고 안내한다", () => {
    const result = prefillRecommendedCourses(planFor("FAKE-MISSING"), courses, makeIds());
    expect(result.roadmap.items).toHaveLength(2);
    expect(result.missingTrackIds).toEqual(["FAKE-MISSING"]);
    expect(result.message).toContain("교육과정 데이터가 없는 트랙");
  });
  it("200개 상한을 넘는 과목은 넣지 않고 남은 수를 안내한다", () => {
    const manyCourses = Array.from({ length: MAX_ROADMAP_ITEMS + 3 }, (_, index) => ({
      ...courses[0], track_id: index < 100 ? "FAKE-T1" : "FAKE-T2", course_code: `FAKE-LIMIT-${index}`,
    }));
    const result = prefillRecommendedCourses(planFor(), manyCourses, makeIds());
    expect(result.roadmap.items).toHaveLength(MAX_ROADMAP_ITEMS);
    expect(result.counts).toEqual({ track1: 100, track2: 100, shared: 0 });
    expect(result.skippedCount).toBe(3);
    expect(result.message).toContain("항목은 200개까지 저장할 수 있어 3개는 넣지 않았어요.");
  });
  it.each([MAX_ROADMAP_ITEMS - 1, MAX_ROADMAP_ITEMS, MAX_ROADMAP_ITEMS + 1])("기존 %i개도 합쳐 상한을 지킨다", (length) => {
    const plan = { ...planFor(), items: Array.from({ length }, (_, index) => ({
      id: `FAKE-EXISTING-${index}`, kind: "external" as const, term: "1-1" as const,
      completed: false, category: "기타" as const, name: "가짜 기존 항목",
    })) };
    const result = prefillRecommendedCourses(plan, sharedCourses, makeIds());
    const added = Math.max(0, MAX_ROADMAP_ITEMS - length);
    expect(result.roadmap.items).toHaveLength(length + added);
    expect(result.roadmap.items.slice(0, length)).toEqual(plan.items);
    expect(result.skippedCount).toBe(3 - added);
  });
});

it("실제 CSV의 트랙 조합에서 합집합·권장 학기·기존 학점 계산을 확인한다", async () => {
  const data = await loadRules();
  const tracks = data.tracks.filter((track) => track.status === "운영");
  for (const [index, first] of tracks.entries()) {
    for (const second of tracks.slice(index + 1)) {
      const plan = createRoadmap({ name: "CSV 조합 검증", track1Id: first.track_id, track2Id: second.track_id, career: "" });
      const result = prefillRecommendedCourses(plan, data.courses, makeIds());
      const selected = data.courses.filter((course) => [first.track_id, second.track_id].includes(course.track_id));
      const codes = new Set(selected.map((course) => course.course_code));
      expect(result.roadmap.items).toHaveLength(Math.min(codes.size, MAX_ROADMAP_ITEMS));
      expect(new Set(result.roadmap.items.flatMap((item) => item.kind === "course" ? [item.courseCode] : [])).size).toBe(result.roadmap.items.length);
      expect(result.skippedCount).toBe(Math.max(0, codes.size - MAX_ROADMAP_ITEMS));
      for (const item of result.roadmap.items) {
        if (item.kind !== "course") throw new Error("교과가 아닌 항목이 들어갔어요");
        const row = data.courses.find((course) => course.track_id === first.track_id && course.course_code === item.courseCode)
          ?? data.courses.find((course) => course.track_id === second.track_id && course.course_code === item.courseCode);
        expect(row).toBeDefined();
        expect(item.term).toBe(`${row!.year}-${row!.semester}`);
        const shared = data.courses.some((course) => course.track_id === first.track_id && course.course_code === item.courseCode)
          && data.courses.some((course) => course.track_id === second.track_id && course.course_code === item.courseCode);
        // P-15: 공통 과목만 어느 트랙에 셀지 정해지고, 한쪽 과목은 그대로 둔다.
        if (shared) expect(["track1", "track2"]).toContain(item.countsFor);
        else expect(item).not.toHaveProperty("countsFor");
      }
      // P-15: 공통 과목을 학점이 적은 쪽에 하나씩 나누므로 두 트랙 전공 학점 차이는 공통 과목 한 개 학점보다 크게 벌어지지 않는다
      // (한쪽에만 있는 과목이 이미 더 많은 경우는 그 차이만큼 줄어든다).
      const credits = summarizeCredits(result.roadmap, data.courses);
      const t1 = Object.values(credits.track1.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0);
      const t2 = Object.values(credits.track2!.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0);
      const before = summarizeCredits({ ...result.roadmap, items: result.roadmap.items.map((item) => item.kind === "course" ? { ...item, countsFor: undefined } : item) }, data.courses);
      const b1 = Object.values(before.track1.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0);
      const b2 = Object.values(before.track2!.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0);
      expect(Math.abs(t1 - t2)).toBeLessThanOrEqual(Math.abs(b1 - b2));
      expect(t1 + t2).toBe(b1 + b2);
    }
  }
  const aiPlan = createRoadmap({ name: "CSV 학점 검증", track1Id: "ai_application", track2Id: "bigdata", career: "" });
  const filled = prefillRecommendedCourses(aiPlan, data.courses, makeIds());
  const credits = summarizeCredits(filled.roadmap, data.courses);
  expect(Object.values(credits.track1.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0)).toBeGreaterThan(0);
  expect(Object.values(credits.track2!.byCategory).reduce((sum, pair) => sum + pair.withPlanned, 0)).toBeGreaterThan(0);
});

describe("채운 뒤 안내", () => {
  it("필요한 학점보다 많으면 빼면서 맞추라고 한다", () => {
    expect(prefillCreditNote(131, 130)).toBe("지금 131학점이고 졸업에는 130학점이 필요해요. 듣지 않을 과목을 빼면서 내 계획으로 맞추세요.");
  });
  it.each([130, 129, 0])("%i학점이면 더 빼라고 하지 않는다", (total) => {
    expect(prefillCreditNote(total, 130)).toBe(`지금 ${total}학점이고 졸업에는 130학점이 필요해요.`);
  });
  it("필요한 학점을 모르면 지금 학점만 말한다", () => {
    expect(prefillCreditNote(156, null)).toBe("지금 156학점이에요. 듣지 않을 과목을 빼면서 내 계획으로 맞추세요.");
  });
  it("찾다에서 온 안내는 공통 과목이 있을 때만 나눠 셌다고 한다", () => {
    const item = { id: "FAKE-1", kind: "course" as const, term: "1-1" as const, completed: false, courseCode: "FAKE-C1", courseName: "가짜 하나", credits: 3, trackId: "FAKE-T1" };
    expect(findPrefillText([item])).toBe("추천 1·2위 트랙의 권장 과목을 넣었어요.");
    expect(findPrefillText([item, { ...item, id: "FAKE-2", countsFor: "track2" }])).toContain("하나씩 나눠 셌어요");
  });
});
