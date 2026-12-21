import { describe, expect, it } from "vitest";
import { exceedsLimit, MAX_ROADMAPS, MAX_ROADMAP_ITEMS } from "@/lib/roadmap/limits";
import { RoadmapStorageError } from "@/lib/roadmap/repository";

describe("로드맵 저장 상한", () => {
  it("서비스 상한과 안내 문구는 공통 값을 쓴다", () => {
    expect(MAX_ROADMAPS).toBe(20);
    expect(MAX_ROADMAP_ITEMS).toBe(200);
    expect(new RoadmapStorageError("limit").message).toBe(
      `로드맵은 ${MAX_ROADMAPS}개까지, 로드맵 하나에 항목은 ${MAX_ROADMAP_ITEMS}개까지 저장할 수 있어요.`,
    );
  });

  it.each([
    [false, MAX_ROADMAPS - 1, false], [false, MAX_ROADMAPS, true], [false, MAX_ROADMAPS + 1, true],
    [true, MAX_ROADMAPS, false], [true, MAX_ROADMAPS + 1, false],
  ])("기존 여부 %s, 로드맵 %s개이면 거절 %s", (exists, roadmapCount, rejected) => {
    expect(exceedsLimit({ exists, roadmapCount, previousItemCount: 0, nextItemCount: 0 })).toBe(rejected);
  });

  it.each([
    [0, MAX_ROADMAP_ITEMS, false], [0, MAX_ROADMAP_ITEMS + 1, true],
    [MAX_ROADMAP_ITEMS, MAX_ROADMAP_ITEMS + 1, true],
    [250, 249, false], [250, 250, false], [250, 251, true],
  ])("항목 %s개 → %s개이면 거절 %s", (previousItemCount, nextItemCount, rejected) => {
    expect(exceedsLimit({ exists: true, roadmapCount: 1, previousItemCount, nextItemCount })).toBe(rejected);
  });
});
