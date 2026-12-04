import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getServerRoadmapRepository } from "@/lib/db/repository";
import { createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError } from "@/lib/roadmap/repository";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("서버 저장소 선택", () => {
  it("dev에서는 사용자별 메모리 저장소를 반환한다", async () => {
    const userId = `fake-selector-${crypto.randomUUID()}`;
    const repo = getServerRoadmapRepository(userId);
    try {
      const saved = createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T01", track2Id: null, career: "" });
      await repo.saveRoadmap(saved);
      expect(await getServerRoadmapRepository(userId).getRoadmap(saved.id)).toEqual(saved);
      expect(await getServerRoadmapRepository(`${userId}-other`).listRoadmaps()).toEqual([]);
    } finally {
      await repo.clearAll();
    }
  });

  it.each(["development", "production", "test"] as const)("키가 있는 %s에서는 Supabase 연결 예정 오류를 던진다", (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    expect(() => getServerRoadmapRepository("fake-user")).toThrowError(expect.objectContaining({
      name: "RoadmapStorageError", code: "unavailable", message: "서버 저장은 아직 연결되지 않았어요",
    }));
  });

  it.each([
    ["production", undefined],
    ["test", undefined],
    ["development", "1"],
    ["production", "1"],
  ] as const)("키 없는 NODE_ENV=%s, VERCEL=%s에서는 unavailable이다", (nodeEnv, vercel) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL", vercel);
    expect(() => getServerRoadmapRepository("fake-user")).toThrowError(expect.objectContaining({
      name: "RoadmapStorageError", code: "unavailable", message: new RoadmapStorageError("unavailable").message,
    }));
  });

  it("잘못된 Supabase 설정은 메모리 저장소로 우회하지 않고 검증 오류를 전파한다", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "invalid-url");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    expect(() => getServerRoadmapRepository("fake-user")).toThrowError(expect.objectContaining({ name: "ZodError" }));
  });
});
