import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/data/schemas";
import { createRoadmap, setCountsFor } from "@/lib/roadmap/ops";
import { roadmapItemSchema, type Roadmap } from "@/lib/roadmap/schema";
import { summarizeCredits } from "@/lib/rules/credits";
import { creditNotices, creditTableRows } from "@/lib/roadmap/checkView";
import { createMemoryRepository, type MemoryStore } from "@/lib/db/memoryRepository";

const now = new Date("2026-12-24T00:00:00.000Z");
const courses: Course[] = ["FAKE-T01", "FAKE-T02"].map((track_id) => ({
  track_id, course_code: "FAKE-SHARED", course_name: "가짜 공통 과목", credits: 3, category: "전선",
  year: 1, semester: 1, source: "https://example.test/fake", as_of: "2026-01-01",
}));
const base = (): Roadmap => ({
  ...createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T01", track2Id: "FAKE-T02", career: "" }, { id: "fake-r", now }),
  items: [roadmapItemSchema.parse({ id: "fake-i", kind: "course", term: "1-1", courseCode: "FAKE-SHARED", courseName: "가짜 공통 과목", trackId: "FAKE-T01", credits: 3 })],
});

describe("공유 과목의 전공 학점 트랙 선택", () => {
  it("로그인 메모리 저장소를 다시 만들어도 선택과 S22 합계가 남고 다른 사용자는 읽지 못한다", async () => {
    const store: MemoryStore = new Map();
    const repo = createMemoryRepository("fake-student", { store });
    const previous = base();
    const result = setCountsFor(previous, "fake-i", "track2", courses);
    if (!result.ok) throw new Error(result.reason);
    await repo.saveRoadmap(result.roadmap);
    const reloaded = await createMemoryRepository("fake-student", { store }).getRoadmap(previous.id);
    expect(reloaded).toEqual(result.roadmap);
    expect(summarizeCredits(reloaded!, courses).track2?.byCategory.전선.withPlanned).toBe(3);
    const other = createMemoryRepository("fake-other", { store });
    expect(await other.getRoadmap(previous.id)).toBeNull();
    expect(await other.listRoadmaps()).toEqual([]);
  });
  it("옛 항목은 1트랙이고 선택을 바꾸면 S21·S22용 합계와 안내가 즉시 바뀐다", () => {
    const previous = base();
    const before = summarizeCredits(previous, courses);
    expect(before.track1.byCategory.전선.withPlanned).toBe(3);
    expect(before.track2?.byCategory.전선.withPlanned).toBe(0);
    const result = setCountsFor(previous, "fake-i", "track2", courses, { now: new Date("2026-12-25T00:00:00Z") });
    if (!result.ok) throw new Error(result.reason);
    const after = summarizeCredits(result.roadmap, courses);
    expect(after.track1.byCategory.전선.withPlanned).toBe(0);
    expect(after.track2?.byCategory.전선.withPlanned).toBe(3);
    expect(creditTableRows(after.track2!)?.find((row) => row.label === "전공선택(전선)")?.withPlanned).toBe(3);
    expect(creditNotices(after, result.roadmap).sharedMessage).toContain("1트랙 0개 · 2트랙 1개");
    expect(after.total).toEqual(before.total);
    expect(after.byTerm).toEqual(before.byTerm);
    expect(result.roadmap.updatedAt).toBe("2026-12-25T00:00:00.000Z");
    const reset = setCountsFor(result.roadmap, "fake-i", "track1", courses);
    if (!reset.ok) throw new Error(reset.reason);
    expect(summarizeCredits(reset.roadmap, courses)).toEqual(before);
  });

  it("현재 시각을 읽거나 입력을 바꾸지 않으며 같은 선택은 원본을 돌려준다", () => {
    const previous = base();
    Object.freeze(previous.items[0]); Object.freeze(previous.items); Object.freeze(previous);
    expect(setCountsFor(previous, "fake-i", "track1", courses)).toEqual({ ok: true, roadmap: previous });
    const result = setCountsFor(previous, "fake-i", "track2", courses);
    expect(result).toEqual(setCountsFor(previous, "fake-i", "track2", courses));
    if (!result.ok) throw new Error(result.reason);
    expect(result.roadmap.updatedAt).toBe(previous.updatedAt);
    expect(previous.items[0]).not.toHaveProperty("countsFor");
  });

  it.each(["noShared", "noTrack2", "missingData", "otherCourse", "unknownCourse", "duplicate"])("공유 과목이 아닌 %s는 실패하고 입력을 보존한다", (scenario) => {
    const previous = base();
    let data = courses;
    if (scenario === "noShared") data = courses.slice(0, 1);
    if (scenario === "noTrack2") previous.track2Id = null;
    if (scenario === "missingData") data = [];
    if (scenario === "otherCourse") previous.items = [roadmapItemSchema.parse({ id: "fake-i", kind: "otherCourse", term: "1-1", name: "가짜 기타", credits: 3 })];
    if (scenario === "unknownCourse") previous.items = [roadmapItemSchema.parse({ ...previous.items[0], courseCode: "FAKE-UNKNOWN" })];
    if (scenario === "duplicate") previous.items.unshift({ ...previous.items[0], id: "fake-first" });
    const snapshot = structuredClone(previous);
    expect(setCountsFor(previous, "fake-i", "track2", data)).toEqual({ ok: false, reason: "notShared" });
    expect(previous).toEqual(snapshot);
  });

  it("없는 항목은 실패하고 중복 항목은 학점을 한 번만 센다", () => {
    const previous = base();
    expect(setCountsFor(previous, "absent", "track2", courses)).toEqual({ ok: false, reason: "notFound" });
    previous.items.push({ ...previous.items[0], id: "fake-duplicate", term: "2-1" });
    const result = setCountsFor(previous, "fake-i", "track2", courses);
    if (!result.ok) throw new Error(result.reason);
    const summary = summarizeCredits(result.roadmap, courses);
    expect(summary.total.withPlanned).toBe(3);
    expect(summary.track2?.byCategory.전선.withPlanned).toBe(3);
    expect(summary.sharedCourses).toHaveLength(1);
  });
});
