import { describe, expect, it, vi } from "vitest";
import { createMemoryRepository, type MemoryStore } from "@/lib/db/memoryRepository";
import { createLocalRepository } from "@/lib/roadmap/localRepository";
import { addItem, createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import type { Profile, Roadmap } from "@/lib/roadmap/schema";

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

const factories: { name: string; create: () => () => RoadmapRepository }[] = [
  { name: "로컬", create: () => {
    const storage = new FakeStorage();
    return () => createLocalRepository({ storage, now: fixedNow });
  } },
  { name: "메모리", create: () => {
    const store: MemoryStore = new Map();
    return () => createMemoryRepository(studentId, { store, now: fixedNow });
  } },
];

describe.each(factories)("$name 저장소 공통 동작", ({ create }) => {
  it("빈 저장소는 기본 정보·대표·로드맵이 없고 체크는 비어 있다", async () => {
    const repo = create()();
    expect(await repo.getProfile()).toBeNull();
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
    expect(await repo.getRoadmap("missing")).toBeNull();
    expect(await repo.listRoadmaps()).toEqual([]);
    expect(await repo.getNonCreditChecks()).toEqual({});
  });

  it("새 저장소에서도 기본 정보·항목·5년 계획·체크·대표를 읽는다", async () => {
    const open = create();
    const repo = open();
    const saved = itemRoadmap();
    saved.fiveYearPlan[0] = { chips: ["취업"], text: "가짜 계획" };
    await repo.saveProfile(profile());
    await repo.saveRoadmap(saved);
    await repo.setNonCreditCheck("FAKE-RULE01", true);
    const reloaded = open();
    expect(await reloaded.getProfile()).toEqual(profile());
    expect(await reloaded.getRoadmap(saved.id)).toEqual(saved);
    expect(await reloaded.listRoadmaps()).toEqual([saved]);
    expect(await reloaded.getPrimaryRoadmapId()).toBe(saved.id);
    expect(await reloaded.getNonCreditChecks()).toEqual({ "FAKE-RULE01": true });
  });

  it("첫 저장을 대표로 두고 명시적으로 바꾸며 다른 저장·삭제로는 바꾸지 않는다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap("fake-second", "2026-02-01T00:00:00.000Z"));
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-first");
    await repo.setPrimaryRoadmap("fake-second");
    await repo.saveRoadmap({ ...roadmap(), name: "바꾼 이름" });
    await repo.deleteRoadmap("fake-first");
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-second");
  });

  it("대표 삭제 시 updatedAt 최신을 고르고 마지막 삭제 후 null로 되돌린다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap("fake-new", "2026-03-01T00:00:00.000Z"));
    await repo.saveRoadmap(roadmap("fake-middle", "2026-02-01T00:00:00.000Z"));
    await repo.deleteRoadmap("fake-first");
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-new");
    await repo.deleteRoadmap("fake-new");
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-middle");
    await repo.deleteRoadmap("fake-middle");
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
    await repo.saveRoadmap(roadmap());
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-first");
  });

  it("updatedAt 내림차순으로 정렬하고 동률이면 저장 순서를 유지한다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap("fake-b", "2026-02-01T00:00:00.000Z"));
    await repo.saveRoadmap(roadmap("fake-a", "2026-02-01T00:00:00.000Z"));
    expect((await repo.listRoadmaps()).map((entry) => entry.id)).toEqual(["fake-b", "fake-a", "fake-first"]);
    await repo.deleteRoadmap("fake-first");
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-b");
    const updated = { ...roadmap("fake-a", "2026-03-01T00:00:00.000Z"), name: "바꾼 이름" };
    await repo.saveRoadmap(updated);
    expect(await repo.listRoadmaps()).toEqual([updated, roadmap("fake-b", "2026-02-01T00:00:00.000Z")]);
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-b");
  });

  it("없는 대표 지정은 not_found이고 없는 로드맵 삭제는 아무것도 바꾸지 않는다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await expect(repo.setPrimaryRoadmap("missing")).rejects.toEqual(new RoadmapStorageError("not_found"));
    await repo.deleteRoadmap("missing");
    expect(await repo.listRoadmaps()).toEqual([roadmap()]);
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-first");
  });

  it("검증 실패는 invalid이며 기존 프로필·로드맵·대표를 보존한다", async () => {
    const repo = create()();
    const saved = itemRoadmap();
    await repo.saveProfile(profile());
    await repo.saveRoadmap(saved);
    await expect(repo.saveProfile({ ...profile(), admissionYear: 0 })).rejects.toEqual(new RoadmapStorageError("invalid"));
    for (const invalid of [
      { ...saved, name: " " },
      { ...saved, name: "x".repeat(41) },
      { ...saved, updatedAt: "invalid-date" },
      { ...saved, fiveYearPlan: [] },
      { ...saved, items: [{ ...saved.items[0], credits: -1 }] } as Roadmap,
    ]) {
      await expect(repo.saveRoadmap(invalid)).rejects.toEqual(new RoadmapStorageError("invalid"));
    }
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.listRoadmaps()).toEqual([saved]);
    expect(await repo.getPrimaryRoadmapId()).toBe(saved.id);
  });

  it("문자열을 다듬고 스키마 밖 필드는 저장하지 않는다", async () => {
    const repo = create()();
    await repo.saveProfile({ ...profile(), extra: "discard" } as Profile);
    await repo.saveRoadmap({ ...roadmap(), id: " fake-first ", name: " 이름 ", extra: "discard" } as Roadmap);
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.getRoadmap("fake-first")).toEqual({ ...roadmap(), name: "이름" });
    expect(await repo.getPrimaryRoadmapId()).toBe("fake-first");
  });

  it("비학점 키를 다듬고 false도 저장하며 잘못된 체크는 거절한다", async () => {
    const repo = create()();
    await repo.setNonCreditCheck(" FAKE-RULE01 ", true);
    await repo.setNonCreditCheck("FAKE-RULE02", true);
    await repo.setNonCreditCheck("FAKE-RULE01", false);
    await expect(repo.setNonCreditCheck(" ", true)).rejects.toEqual(new RoadmapStorageError("invalid"));
    await expect(repo.setNonCreditCheck("FAKE-RULE03", "true" as unknown as boolean)).rejects.toEqual(new RoadmapStorageError("invalid"));
    const checks = await repo.getNonCreditChecks();
    checks["FAKE-RULE02"] = false;
    expect(await repo.getNonCreditChecks()).toEqual({ "FAKE-RULE01": false, "FAKE-RULE02": true });
  });

  it("clearAll은 전체 학생 데이터를 지우고 다시 저장할 수 있다", async () => {
    const open = create();
    const repo = open();
    await repo.saveProfile(profile());
    await repo.saveRoadmap(itemRoadmap());
    await repo.setNonCreditCheck("FAKE-RULE01", true);
    await repo.clearAll();
    await repo.clearAll();
    const reloaded = open();
    expect(await reloaded.getProfile()).toBeNull();
    expect(await reloaded.listRoadmaps()).toEqual([]);
    expect(await reloaded.getPrimaryRoadmapId()).toBeNull();
    expect(await reloaded.getNonCreditChecks()).toEqual({});
    await reloaded.saveRoadmap(roadmap());
    expect(await reloaded.getPrimaryRoadmapId()).toBe("fake-first");
  });
});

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
