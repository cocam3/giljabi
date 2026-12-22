import { describe, expect, it, vi } from "vitest";
import { copyLatestRoadmap, setLatestRoadmapPublic } from "@/components/roadmap/roadmapListActions";
import { createLocalRepository, createRoadmap, type Roadmap } from "@/lib/roadmap";

const now = new Date("2026-12-05T00:00:00.000Z");
function fixture(): Roadmap {
  return createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T01", track2Id: null, career: "테스트" }, { id: "fake-roadmap", now: new Date("2026-12-01T00:00:00.000Z") });
}
function repository() {
  return createLocalRepository({ storage: { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 } });
}

describe("목록의 공개·복사는 최신 로드맵을 사용한다", () => {
  it.each([true, false])("공개 설정 %s는 최신 항목·메모·5년 계획을 보존한다", async (isPublic) => {
    const repo = repository();
    const stale = fixture();
    await repo.saveRoadmap(stale);
    const latest: Roadmap = {
      ...stale, name: "다른 기기에서 바꾼 이름", isPublic: !isPublic,
      items: [{ id: "added-item", term: "1-2", kind: "external", category: "기타", name: "가짜 활동", completed: true, memo: "최신 메모" }],
      fiveYearPlan: [{ chips: ["취업"], text: "최신 계획" }, ...stale.fiveYearPlan.slice(1)],
      termGoals: { "1-1": "가짜 학기 목표" },
    };
    await repo.saveRoadmap(latest);
    const get = vi.spyOn(repo, "getRoadmap");
    const save = vi.spyOn(repo, "saveRoadmap");
    expect(await setLatestRoadmapPublic(repo, stale.id, isPublic, now)).toBeNull();
    expect(get).toHaveBeenCalledExactlyOnceWith(stale.id);
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...latest, isPublic, updatedAt: now.toISOString() });
  });

  it("복사도 그 사이 추가한 항목을 읽어 새 ID로 저장한다", async () => {
    const repo = repository();
    const stale = fixture();
    await repo.saveRoadmap(stale);
    const latest: Roadmap = { ...stale, name: "최신 이름", items: [
      { id: "added-item", term: "1-2", kind: "external", category: "기타", name: "가짜 활동", completed: true, memo: "최신 메모" },
    ] };
    await repo.saveRoadmap(latest);
    const get = vi.spyOn(repo, "getRoadmap");
    const save = vi.spyOn(repo, "saveRoadmap");
    const makeId = vi.fn().mockReturnValueOnce("copy-id").mockReturnValueOnce("copy-item-id");
    expect(await copyLatestRoadmap(repo, stale.id, makeId, now)).toBeNull();
    expect(get).toHaveBeenCalledExactlyOnceWith(stale.id);
    expect(save).toHaveBeenCalledExactlyOnceWith({
      ...latest, id: "copy-id", name: "최신 이름 복사본", isPublic: false,
      items: [{ ...latest.items[0], id: "copy-item-id" }], createdAt: now.toISOString(), updatedAt: now.toISOString(),
    });
    expect(await repo.getRoadmap(stale.id)).toEqual(latest);
  });

  it.each(["공개", "복사"])("%s 시 삭제된 로드맵은 알림 문구를 반환하고 저장하지 않는다", async (action) => {
    const repo = repository();
    const save = vi.spyOn(repo, "saveRoadmap");
    const result = action === "공개"
      ? await setLatestRoadmapPublic(repo, "missing", true, now)
      : await copyLatestRoadmap(repo, "missing", () => "unused", now);
    expect(result).toBe("로드맵을 찾을 수 없어요");
    expect(save).not.toHaveBeenCalled();
  });
});
