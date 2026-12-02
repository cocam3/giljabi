import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { createMemoryRepository } from "./memoryRepository";
import { getBackendMode } from "./mode";

export function getServerRoadmapRepository(userId: string): RoadmapRepository {
  switch (getBackendMode()) {
    case "dev":
      return createMemoryRepository(userId);
    case "supabase":
      // T-028에서 이 분기만 바꾼다.
      throw new RoadmapStorageError("unavailable", "서버 저장은 아직 연결되지 않았어요");
    case "none":
      throw new RoadmapStorageError("unavailable");
  }
}
