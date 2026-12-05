import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/data/schemas";
import { addItem, createRoadmap } from "@/lib/roadmap";
import { coursePanelRows, courseRowToItemInput, validateOtherCourseInput } from "@/lib/roadmap/panel";

const course = (trackId: string, code: string, name: string, year: number, semester: number): Course => ({
  track_id: trackId, course_code: code, course_name: name, year, semester, category: "전선", credits: 3,
  source: "https://example.com", as_of: "2026-01-01",
});
const courses: Course[] = [
  course("FAKE-T1", "FAKE-C21", "가짜 2-1", 2, 1),
  course("FAKE-T1", "FAKE-C11", "가짜 1-1", 1, 1),
  course("FAKE-T1", "FAKE-C12", "가짜 1-2", 1, 2),
  course("FAKE-T1", "FAKE-C12", "가짜 중복 행", 1, 2),
  course("FAKE-T2", "FAKE-C21", "가짜 2-1 공통", 2, 1),
  course("FAKE-T2", "FAKE-C22", "가짜 T2", 2, 2),
  course("FAKE-OTHER", "FAKE-CXX", "가짜 다른 트랙", 1, 1),
];
const createPlan = (track2Id: string | null = null) => createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T1", track2Id, career: "" }, { id: "FAKE-PLAN", now: new Date("2026-01-01T00:00:00.000Z") });

describe("coursePanelRows", () => {
  it("returns only the first track group when there is no second track", () => {
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" }).map((group) => group.trackId)).toEqual(["FAKE-T1"]);
  });
  it("returns first and second track groups in order", () => {
    expect(coursePanelRows(courses, createPlan("FAKE-T2"), { targetTerm: "1-1", query: "" }).map((group) => group.trackId)).toEqual(["FAKE-T1", "FAKE-T2"]);
  });
  it("does not show courses from other tracks", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.some((row) => row.courseCode === "FAKE-CXX")).toBe(false);
  });
  it("keeps one row for duplicate codes within a track", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.filter((row) => row.courseCode === "FAKE-C12")).toHaveLength(1);
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C12")?.courseName).toBe("가짜 1-2");
  });
  it("puts the target recommendation first, then sorts remaining recommendations by term", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "2-1", query: "" });
    expect(groups[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C21", "FAKE-C11", "FAKE-C12"]);
  });
  it("keeps term order without target priority for seasonal targets", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-S", query: "" });
    expect(groups[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C11", "FAKE-C12", "FAKE-C21"]);
    expect(groups[0].rows.some((row) => row.recommendedForTarget)).toBe(false);
  });
  it("reports an existing course term in both track groups", () => {
    const plan = createPlan("FAKE-T2");
    const added = addItem(plan, { id: "FAKE-ITEM", term: "3-2", completed: false, kind: "course", courseCode: "FAKE-C21", courseName: "가짜 과목", credits: 3, trackId: "FAKE-T1" });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const groups = coursePanelRows(courses, added.roadmap, { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C21")?.existingTerm).toBe("3-2");
    expect(groups[1].rows.find((row) => row.courseCode === "FAKE-C21")?.existingTerm).toBe("3-2");
  });
  it("marks courses shared across both selected tracks", () => {
    const groups = coursePanelRows(courses, createPlan("FAKE-T2"), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C21")?.shared).toBe(true);
    expect(groups[1].rows.find((row) => row.courseCode === "FAKE-C21")?.shared).toBe(true);
  });
  it("filters by partial name and code without case sensitivity or surrounding spaces", () => {
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: " 가짜 1-2 " })[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C12"]);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "fake-c21" })[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C21"]);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: " " })[0].rows).toHaveLength(3);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "없는값" })[0].rows).toEqual([]);
  });
  it("marks a track without course rows as having no data", () => {
    const groups = coursePanelRows(courses, createPlan("FAKE-MISSING"), { targetTerm: "1-1", query: "" });
    expect(groups[1]).toEqual({ trackId: "FAKE-MISSING", hasData: false, rows: [] });
  });
  it("converts a row to an input accepted by addItem and rejects a duplicate", () => {
    const row = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" })[0].rows[0];
    const input = courseRowToItemInput(row, "2-1", "FAKE-ITEM");
    const first = addItem(createPlan(), input);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(addItem(first.roadmap, { ...input, id: "FAKE-ITEM-2" })).toEqual({ ok: false, reason: "duplicate", existingTerm: "2-1" });
  });
});

describe("validateOtherCourseInput", () => {
  it.each(["3", "0", "0.5", "99.9"]) ("accepts %s credits", (credits) => {
    expect(validateOtherCourseInput({ name: " 가짜 기타 과목 ", credits })).toEqual({ ok: true, value: { name: "가짜 기타 과목", credits: Number(credits) } });
  });
  it("rejects an empty or whitespace-only name", () => {
    for (const name of ["", "   "]) {
      const result = validateOtherCourseInput({ name, credits: "3" });
      expect(result.ok).toBe(false);
      if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeUndefined(); }
    }
  });
  it("accepts a 100-character name and rejects a longer one", () => {
    expect(validateOtherCourseInput({ name: "가".repeat(100), credits: "3" }).ok).toBe(true);
    const result = validateOtherCourseInput({ name: "가".repeat(101), credits: "3" });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeUndefined(); }
  });
  it.each(["", "문자", "-1", "100", "1.25"]) ("rejects credits %s", (credits) => {
    const result = validateOtherCourseInput({ name: "가짜 과목", credits });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.credits).toBeDefined(); expect(result.errors.name).toBeUndefined(); }
  });
  it("rejects decimal forms without digits on either side of the point", () => {
    for (const credits of ["3.", ".5"]) {
      const result = validateOtherCourseInput({ name: "가짜 과목", credits });
      expect(result.ok).toBe(false);
      if (!result.ok) { expect(result.errors.credits).toBeDefined(); expect(result.errors.name).toBeUndefined(); }
    }
  });
  it("trims surrounding spaces from credits", () => {
    expect(validateOtherCourseInput({ name: "가짜 과목", credits: " 3 " })).toEqual({ ok: true, value: { name: "가짜 과목", credits: 3 } });
  });
  it("reports both name and credit errors together", () => {
    const result = validateOtherCourseInput({ name: "", credits: "3." });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeDefined(); }
  });
});
