import type { Roadmap, RoadmapRepository } from "@/lib/roadmap";
import { copyRoadmap } from "@/lib/db/accountView";

async function saveLatestRoadmap(
  repository: RoadmapRepository, id: string, update: (roadmap: Roadmap) => Roadmap,
): Promise<string | null> {
  const latest = await repository.getRoadmap(id);
  if (!latest) return "로드맵을 찾을 수 없어요";
  await repository.saveRoadmap(update(latest));
  return null;
}

export function copyLatestRoadmap(repository: RoadmapRepository, id: string, makeId: () => string, now: Date) {
  return saveLatestRoadmap(repository, id, (latest) => copyRoadmap(latest, makeId, now));
}

export function setLatestRoadmapPublic(repository: RoadmapRepository, id: string, isPublic: boolean, now: Date) {
  return saveLatestRoadmap(repository, id, (latest) => ({ ...latest, isPublic, updatedAt: now.toISOString() }));
}
