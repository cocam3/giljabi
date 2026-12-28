import { describe, expect, it } from "vitest";
import type { Course } from "@/lib/data/schemas";
import { balanceSharedCourses } from "@/lib/roadmap/balanceShared";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap/schema";

const row = (track: string, code: string, credits = 3, year = 1, semester = 1): Course => ({
  track_id: track, course_code: code, course_name: code, category: "전선", credits, year, semester,
  source: "https://example.test", as_of: "2026-12-01",
} as unknown as Course);

const course = (id: string, code: string, term = "1-1", countsFor?: "track1" | "track2") => ({
  id, kind: "course" as const, term, completed: false, courseCode: code, courseName: code, credits: 3, trackId: "A",
  ...(countsFor ? { countsFor } : {}),
});

function make(items: ReturnType<typeof course>[], track2Id: string | null = "B"): Roadmap {
  return roadmapSchema.parse({
    id: "r", name: "테스트", track1Id: "A", track2Id, career: "", showSeasonal: false, items, isPublic: false,
    fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })), createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  });
}

const courses = [row("A", "S1"), row("B", "S1"), row("A", "S2"), row("B", "S2"), row("A", "S3"), row("B", "S3"), row("A", "OnlyA"), row("B", "OnlyB")];
const side = (roadmap: Roadmap, id: string) => {
  const item = roadmap.items.find((entry) => entry.id === id);
  return item?.kind === "course" ? item.countsFor : undefined;
};

describe("balanceSharedCourses (P-15)", () => {
  it("공통 과목을 학점이 적은 트랙에 하나씩 나눈다 (같으면 1트랙)", () => {
    const result = balanceSharedCourses(make([course("1", "S1"), course("2", "S2"), course("3", "S3")]), courses);
    expect([side(result, "1"), side(result, "2"), side(result, "3")]).toEqual(["track1", "track2", "track1"]);
  });
  it("한쪽에만 있는 과목 학점을 먼저 세고 나눈다", () => {
    const result = balanceSharedCourses(make([course("a", "OnlyA"), course("1", "S1"), course("2", "S2")]), courses);
    expect([side(result, "1"), side(result, "2")]).toEqual(["track2", "track1"]);
  });
  it("학생이 이미 고른 값과 대상이 아닌 항목은 바꾸지 않는다", () => {
    const roadmap = make([course("1", "S1", "1-1", "track2"), course("2", "S2"), course("3", "S3")]);
    const result = balanceSharedCourses(roadmap, courses, new Set(["3"]));
    expect(side(result, "1")).toBe("track2");
    expect(side(result, "2")).toBeUndefined();
    expect(side(result, "3")).toBe("track1");
  });
  it("2트랙이 없으면 그대로 돌려준다", () => {
    const roadmap = make([course("1", "S1")], null);
    expect(balanceSharedCourses(roadmap, courses)).toBe(roadmap);
  });
  it("같은 입력이면 같은 결과", () => {
    const roadmap = make([course("1", "S1"), course("2", "S2")]);
    expect(balanceSharedCourses(roadmap, courses)).toEqual(balanceSharedCourses(roadmap, courses));
  });
});
