import { describe, expect, it } from "vitest";
import type { Course } from "../../lib/data/schemas";
import { createRoadmap, addItem, type Roadmap } from "../../lib/roadmap";
import { recommendedCourseItems } from "../../lib/roadmap/prefill";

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
