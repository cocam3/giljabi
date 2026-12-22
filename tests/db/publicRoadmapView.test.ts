import { afterEach, describe, expect, it, vi } from "vitest";
import type { Course } from "@/lib/data/schemas";
import { publicRoadmapSchema, type PublicRoadmap } from "@/lib/db/publicRoadmaps";
import { coursesToCheck, importPublicRoadmap } from "@/lib/db/publicRoadmapView";
import { roadmapSchema } from "@/lib/roadmap/schema";

const now = new Date("2026-12-19T00:00:00.000Z");
function ids() { let index = 0; return vi.fn(() => `fake-new-${index++}`); }
function source(patch: Partial<PublicRoadmap> = {}): PublicRoadmap {
  return publicRoadmapSchema.parse({
    id: "fake-source", isExample: true, track1Id: "FAKE-A", track2Id: "FAKE-B", career: "가짜 진로",
    termCount: 1, importCount: 10, showSeasonal: false,
    items: [{ kind: "course", term: "1-1", name: "원래 가짜 과목", courseCode: "FAKE-001", trackId: "FAKE-A" }], ...patch,
  });
}
function course(patch: Partial<Course> = {}): Course {
  return { track_id: "FAKE-A", course_code: "FAKE-001", course_name: "학교 데이터의 가짜 과목", credits: 3,
    year: 1, semester: 1, category: "전필", source: "https://example.com/fake", as_of: "2026-12-19", ...patch };
}

describe("공개 로드맵 가져오기", () => {
  it("진로가 없으면 기본 이름, 있으면 진로를 붙인다", () => {
    expect(importPublicRoadmap(source({ career: "" }), [], ids(), now).name).toBe("가져온 로드맵");
    expect(importPublicRoadmap(source(), [], ids(), now).name).toBe("가져온 로드맵 · 가짜 진로");
  });

  it.each([39, 40, 41])("이름 %s자 경계에서 40자를 넘지 않는다", (length) => {
    const prefix = "가져온 로드맵 · ";
    const result = importPublicRoadmap(source({ career: "가".repeat(length - prefix.length) }), [], ids(), now);
    expect(result.name).toBe(prefix + "가".repeat(Math.min(length, 40) - prefix.length));
    expect(roadmapSchema.safeParse(result).success).toBe(true);
  });

  it.each(["😀".repeat(35), "가".repeat(29) + "😀끝", "가".repeat(28) + "😀끝"])("이모지를 반으로 자르지 않는다: %s", (career) => {
    const result = importPublicRoadmap(source({ career }), [], ids(), now);
    expect(result.name.length).toBeLessThanOrEqual(40);
    expect(result.name.isWellFormed()).toBe(true);
    expect(roadmapSchema.safeParse(result).success).toBe(true);
  });

  it("다른 트랙의 같은 코드보다 원래 트랙의 이름·학점을 우선한다", () => {
    const courses = [course({ track_id: "FAKE-B", credits: 1, course_name: "다른 가짜 과목" }), course()];
    const result = importPublicRoadmap(source(), courses, ids(), now);
    expect(result.items[0]).toMatchObject({ kind: "course", courseName: "학교 데이터의 가짜 과목", credits: 3, trackId: "FAKE-A" });
    expect(coursesToCheck(source(), courses)).toEqual([]);
  });

  it("원래 트랙에 없으면 로드맵의 다른 트랙에서 찾아 트랙도 맞춘다", () => {
    const courses = [course({ track_id: "FAKE-X", credits: 9 }), course({ track_id: "FAKE-B", credits: 2 })];
    expect(importPublicRoadmap(source(), courses, ids(), now).items[0]).toMatchObject({ credits: 2, trackId: "FAKE-B", courseName: "학교 데이터의 가짜 과목" });
    expect(coursesToCheck(source(), courses)).toEqual([]);
  });

  it("로드맵과 무관한 트랙의 코드만 같으면 확인 필요로 남긴다", () => {
    const original = source();
    const courses = [course({ track_id: "FAKE-X" }), course({ course_code: "FAKE-OTHER" })];
    const result = importPublicRoadmap(original, courses, ids(), now);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ kind: "course", courseName: "원래 가짜 과목", credits: 0, courseCode: "FAKE-001", trackId: "FAKE-A" });
    expect(coursesToCheck(original, courses)).toEqual(original.items);
  });

  it("빈 학교 데이터에서도 교과를 지우지 않는다", () => {
    expect(importPublicRoadmap(source(), [], ids(), now).items[0]).toMatchObject({ courseName: "원래 가짜 과목", credits: 0 });
    expect(coursesToCheck(source(), [])).toHaveLength(1);
  });

  it("모든 종류의 항목을 새 ID·미완료로 복사하고 비공개·빈 5년 계획으로 만든다", () => {
    const original = source();
    original.items.push(
      { kind: "otherCourse", term: "1-2", name: "가짜 기타 과목" },
      { kind: "extracurricular", term: "2-1", name: "가짜 비교과", programId: "FAKE-P" },
      { kind: "academic", term: "3-1", name: "가짜 학사제도", mdId: "FAKE-M" },
      { kind: "external", term: "4-2", name: "가짜 교외활동", category: "인턴" },
    );
    const makeId = ids();
    const result = importPublicRoadmap(original, [course()], makeId, now);
    expect(makeId).toHaveBeenCalledTimes(6);
    expect(new Set([result.id, ...result.items.map((item) => item.id)]).size).toBe(6);
    expect(result).toMatchObject({ id: "fake-new-0", isPublic: false, track1Id: original.track1Id, track2Id: original.track2Id,
      createdAt: now.toISOString(), updatedAt: now.toISOString(), fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })) });
    expect(result.items.every((item) => !item.completed)).toBe(true);
    expect(result.items.filter((item) => item.kind !== "otherCourse").every((item) => item.memo === undefined)).toBe(true);
    expect(result.items[1]).toMatchObject({ kind: "otherCourse", credits: 0, memo: "학점을 확인해 주세요. 가져온 로드맵에는 학점이 없어요." });
    expect(result.items[2]).toMatchObject({ programId: "FAKE-P" });
    expect(result.items[3]).toMatchObject({ mdId: "FAKE-M" });
    expect(result.items[4]).toMatchObject({ category: "인턴" });
  });

  it("원본·학교 데이터를 바꾸지 않고 결과에도 참조를 공유하지 않는다", () => {
    const original = source(); const courses = [course()];
    const before = structuredClone({ original, courses });
    const result = importPublicRoadmap(original, courses, ids(), now);
    result.items[0].memo = "새 메모"; result.fiveYearPlan[0].chips.push("취업");
    expect({ original, courses }).toEqual(before);
    expect(result.fiveYearPlan[1].chips).toEqual([]);
  });

  it.each(["1-S", "4-W"] as const)("%s 항목이 있으면 원본 설정과 무관하게 계절학기를 켠다", (term) => {
    const original = source(); original.items[0].term = term;
    expect(importPublicRoadmap(original, [], ids(), now).showSeasonal).toBe(true);
    expect(original.showSeasonal).toBe(false);
  });

  it("계절학기 항목이 없어도 원본의 보이기 설정을 유지한다", () => {
    expect(importPublicRoadmap(source({ showSeasonal: true }), [], ids(), now).showSeasonal).toBe(true);
    expect(importPublicRoadmap(source(), [], ids(), now).showSeasonal).toBe(false);
  });
});

describe("이 기기의 공개 로드맵 가져오기 집계", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  async function setup() {
    vi.resetModules();
    const values = new Map<string, string>();
    const storage = { getItem: vi.fn((key: string) => values.get(key) ?? null), setItem: vi.fn((key: string, value: string) => { values.set(key, value); }) };
    vi.stubGlobal("localStorage", storage);
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    return { values, storage, fetch, ...await import("@/components/roadmaps/importCount") };
  }

  it("연달아 불러도 한 번만 집계하고, 서버와 기기에는 ID만 남긴다", async () => {
    const { recordImportOnce, fetch, values } = await setup();
    recordImportOnce("fake-public"); recordImportOnce("fake-public");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/roadmaps/fake-public/import", { method: "POST", keepalive: true, cache: "no-store" });
    expect([...values.values()]).toEqual(['["fake-public"]']);
  });

  it("페이지를 새로 읽어 메모리가 비어도 기기의 ID 기록으로 중복을 막는다", async () => {
    const { recordImportOnce, fetch } = await setup();
    recordImportOnce("fake-public");
    vi.resetModules();
    const reloaded = await import("@/components/roadmaps/importCount");
    reloaded.recordImportOnce("fake-public");
    reloaded.recordImportOnce("fake-other");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][0]).toBe("/api/roadmaps/fake-other/import");
  });

  it("localStorage 접근이 막혀도 던지지 않고 현재 탭에서 한 번만 집계한다", async () => {
    const { recordImportOnce, fetch, storage } = await setup();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    storage.getItem.mockImplementation(() => { throw new Error("unavailable"); });
    storage.setItem.mockImplementation(() => { throw new Error("unavailable"); });
    expect(() => { recordImportOnce("fake-public"); recordImportOnce("fake-public"); }).not.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalled();
  });

  it.each(["broken JSON", '[42]', '{"account":"should-not-be-used"}'])("손상된 ID 기록 %s는 오류를 남기고 새 기록을 쓴다", async (raw) => {
    const { recordImportOnce, fetch, values } = await setup();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    values.set("giljabi:imported-public-roadmap-ids:v1", raw);
    recordImportOnce("fake-public");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalled();
    expect([...values.values()]).toEqual(['["fake-public"]']);
  });

  it.each(["network", "http"])("집계 %s 실패는 저장 성공을 뒤집지 않고 경고로 남긴다", async (mode) => {
    const { recordImportOnce, fetch } = await setup();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    if (mode === "network") fetch.mockRejectedValue(new Error("offline"));
    else fetch.mockResolvedValue(new Response(null, { status: 503 }));
    expect(() => recordImportOnce("fake-public")).not.toThrow();
    await vi.waitFor(() => expect(warning).toHaveBeenCalledWith("로드맵은 가져왔지만 가져간 수를 반영하지 못했습니다."));
    recordImportOnce("fake-public");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
