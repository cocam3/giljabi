import { describe, expect, it, vi } from "vitest";
import { createMemoryRepository, type MemoryStore } from "@/lib/db/memoryRepository";
import { createLocalRepository } from "@/lib/roadmap/localRepository";
import { addItem, createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import type { Profile } from "@/lib/roadmap/schema";

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

const studentId = "00000000-0000-4000-8000-000000000001";
const adminId = "00000000-0000-4000-8000-000000000002";
const fixedNow = () => new Date("2026-12-02T00:00:00.000Z");
const profile = (): Profile => ({ admissionYear: 2025, dayNight: "주간", currentYear: 1, currentSemester: 1 });
const roadmap = (id = "fake-first", date = "2026-01-01T00:00:00.000Z") => createRoadmap(
  { name: `가짜 ${id}`, track1Id: "FAKE-T01", track2Id: null, career: "" },
  { id, now: new Date(date) },
);
const itemRoadmap = () => {
  const result = addItem(roadmap(), { kind: "otherCourse", id: "fake-item", term: "1-1", name: "가짜 교과", credits: 1 }, { now: fixedNow() });
  if (!result.ok) throw new Error("unexpected duplicate");
  return result.roadmap;
};

// 공통 시나리오는 supabaseRepository.test.ts에서 세 저장소에 함께 적용한다.
describe("메모리 저장소 고유 동작", () => {
  it("공개 설정을 보존하며 로컬 저장소는 비공개로 저장한다", async () => {
    const saved = { ...roadmap(), isPublic: true };
    const storage = new FakeStorage();
    const local = createLocalRepository({ storage });
    const memory = createMemoryRepository(studentId, { store: new Map() });
    await local.saveRoadmap(saved);
    await memory.saveRoadmap(saved);
    expect((await createLocalRepository({ storage }).getRoadmap(saved.id))?.isPublic).toBe(false);
    expect((await memory.getRoadmap(saved.id))?.isPublic).toBe(true);
  });

  it("입력과 조회 결과의 중첩 객체를 바꿔도 저장값은 그대로다", async () => {
    const repo = createMemoryRepository(studentId, { store: new Map() });
    const inputProfile = profile();
    const inputRoadmap = itemRoadmap();
    const expected = structuredClone(inputRoadmap);
    await repo.saveProfile(inputProfile);
    await repo.saveRoadmap(inputRoadmap);
    inputProfile.currentYear = 4;
    inputRoadmap.items[0].memo = "입력 변경";
    inputRoadmap.fiveYearPlan[0].chips.push("취업");
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.getRoadmap(expected.id)).toEqual(expected);

    const readProfile = await repo.getProfile();
    const readRoadmap = await repo.getRoadmap(expected.id);
    expect(readProfile).not.toBeNull();
    expect(readRoadmap).not.toBeNull();
    readProfile!.currentYear = 3;
    readRoadmap!.items[0].memo = "조회 변경";
    readRoadmap!.fiveYearPlan[0].text = "조회 변경";
    const list = await repo.listRoadmaps();
    list[0].fiveYearPlan[0].chips.push("시험");
    list[0].items.length = 0;
    list.push(roadmap("fake-extra"));
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.listRoadmaps()).toEqual([expected]);
  });

  it("같은 ID의 저장소는 최신 상태를 공유하고 사용자 간 데이터·삭제는 분리한다", async () => {
    const store: MemoryStore = new Map();
    const student = createMemoryRepository(studentId, { store });
    const studentAgain = createMemoryRepository(studentId, { store });
    const admin = createMemoryRepository(adminId, { store });
    await student.saveProfile(profile());
    await student.saveRoadmap(roadmap());
    await student.setNonCreditCheck("FAKE-RULE01", true);
    expect(await admin.getProfile()).toBeNull();
    expect(await admin.getRoadmap("fake-first")).toBeNull();
    expect(await admin.listRoadmaps()).toEqual([]);
    expect(await admin.getPrimaryRoadmapId()).toBeNull();
    expect(await admin.getNonCreditChecks()).toEqual({});
    await expect(admin.setPrimaryRoadmap("fake-first")).rejects.toEqual(new RoadmapStorageError("not_found"));
    await admin.deleteRoadmap("fake-first");
    expect(await studentAgain.getRoadmap("fake-first")).toEqual(roadmap());
    await admin.saveRoadmap({ ...roadmap(), name: "가짜 관리자 계획" });
    await studentAgain.setNonCreditCheck("FAKE-RULE02", false);
    expect(await student.getNonCreditChecks()).toEqual({ "FAKE-RULE01": true, "FAKE-RULE02": false });
    await studentAgain.clearAll();
    expect(await student.getProfile()).toBeNull();
    expect(await student.listRoadmaps()).toEqual([]);
    expect(await admin.getRoadmap("fake-first")).toEqual({ ...roadmap(), name: "가짜 관리자 계획" });
  });

  it("기본 store는 모듈을 다시 읽어도 유지된다", async () => {
    const userId = `fake-hmr-${crypto.randomUUID()}`;
    const repo = createMemoryRepository(userId);
    try {
      await repo.saveRoadmap(itemRoadmap());
      vi.resetModules();
      const reloaded = await import("@/lib/db/memoryRepository");
      expect(await reloaded.createMemoryRepository(userId).getRoadmap("fake-first")).toEqual(itemRoadmap());
    } finally {
      await repo.clearAll();
    }
  });
});
