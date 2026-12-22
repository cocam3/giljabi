import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { getCurrentUserId } from "./auth";
import { getBackendMode } from "./mode";
import { createPublicMemoryRepository } from "./publicMemory";
import type { PublicRoadmapRepository } from "./publicRoadmaps";
import { createPublicSupabaseRepository } from "./publicSupabase";
import { createSupabaseServerClient } from "./server";

export async function getServerPublicRoadmapRepository(): Promise<PublicRoadmapRepository> {
  switch (getBackendMode()) {
    case "dev": return createPublicMemoryRepository(await getCurrentUserId());
    case "supabase": {
      const client = await createSupabaseServerClient();
      if (!client) throw new RoadmapStorageError("unavailable");
      return createPublicSupabaseRepository(client);
    }
    case "none": throw new RoadmapStorageError("unavailable");
  }
}
