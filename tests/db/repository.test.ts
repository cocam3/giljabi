import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getServerRoadmapRepository } from "@/lib/db/repository";
import { createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { createSupabaseServerClient } from "@/lib/db/server";
import { createSupabaseRepository } from "@/lib/db/supabaseRepository";
import { createClient } from "@supabase/supabase-js";
import { createMemoryRepository } from "@/lib/db/memoryRepository";

vi.mock("@/lib/db/server", () => ({ createSupabaseServerClient: vi.fn() }));
vi.mock("@/lib/db/supabaseRepository", () => ({ createSupabaseRepository: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("서버 저장소 선택", () => {
  it("dev에서는 사용자별 메모리 저장소를 반환한다", async () => {
    const userId = `fake-selector-${crypto.randomUUID()}`;
    const repo = await getServerRoadmapRepository(userId);
    try {
      const saved = createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T01", track2Id: null, career: "" });
      await repo.saveRoadmap(saved);
      expect(await (await getServerRoadmapRepository(userId)).getRoadmap(saved.id)).toEqual(saved);
      expect(await (await getServerRoadmapRepository(`${userId}-other`)).listRoadmaps()).toEqual([]);
      expect(createSupabaseServerClient).not.toHaveBeenCalled();
    } finally {
      await repo.clearAll();
    }
  });

  it.each(["development", "production", "test"] as const)("키가 있는 %s에서는 학생 세션으로 Supabase 저장소를 연다", async (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    const client = createClient("https://fake-project.supabase.co", "fake-anon-key", { auth: { persistSession: false } });
    const repo = createMemoryRepository("fake-selector", { store: new Map() });
    vi.mocked(createSupabaseServerClient).mockResolvedValue(client);
    vi.mocked(createSupabaseRepository).mockReturnValue(repo);
    expect(await getServerRoadmapRepository("fake-user")).toBe(repo);
    expect(createSupabaseServerClient).toHaveBeenCalledWith();
    expect(createSupabaseRepository).toHaveBeenCalledWith(client, "fake-user");
  });

  it.each([
    ["production", undefined],
    ["test", undefined],
    ["development", "1"],
    ["production", "1"],
  ] as const)("키 없는 NODE_ENV=%s, VERCEL=%s에서는 unavailable이다", async (nodeEnv, vercel) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL", vercel);
    await expect(getServerRoadmapRepository("fake-user")).rejects.toThrowError(expect.objectContaining({
      name: "RoadmapStorageError", code: "unavailable", message: new RoadmapStorageError("unavailable").message,
    }));
  });

  it("잘못된 Supabase 설정은 메모리 저장소로 우회하지 않고 검증 오류를 전파한다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "invalid-url");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    await expect(getServerRoadmapRepository("fake-user")).rejects.toThrowError(expect.objectContaining({ name: "ZodError" }));
  });

  it("클라이언트를 얻지 못하면 unavailable이다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    vi.mocked(createSupabaseServerClient).mockResolvedValue(null);
    await expect(getServerRoadmapRepository("fake-user")).rejects.toEqual(new RoadmapStorageError("unavailable"));
  });
});
