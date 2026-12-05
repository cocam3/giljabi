import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { createMemoryRepository } from "./memoryRepository";
import { getBackendMode } from "./mode";
import { createSupabaseServerClient } from "./server";
import { createSupabaseRepository } from "./supabaseRepository";

// 학생 세션을 읽어 서버 저장소를 비동기로 연다.
export async function getServerRoadmapRepository(userId: string): Promise<RoadmapRepository> {
  switch (getBackendMode()) {
    case "dev":
      return createMemoryRepository(userId);
    case "supabase": {
      const client = await createSupabaseServerClient();
      if (!client) throw new RoadmapStorageError("unavailable");
      return createSupabaseRepository(client, userId);
    }
    case "none":
      throw new RoadmapStorageError("unavailable");
  }
}
