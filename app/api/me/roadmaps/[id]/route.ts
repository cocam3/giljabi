import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { roadmapSchema } from "@/lib/roadmap/schema";
import { json, parseBody, withRepository, type RoadmapContext } from "../../_shared";

export async function GET(request: Request, context: RoadmapContext) {
  return withRepository(request, async (repo) => json(await repo.getRoadmap((await context.params).id)));
}

export async function PUT(request: Request, context: RoadmapContext) {
  return withRepository(request, async (repo, body) => {
    const roadmap = parseBody(body, roadmapSchema);
    if (roadmap.id !== (await context.params).id) throw new RoadmapStorageError("invalid");
    await repo.saveRoadmap(roadmap);
  });
}

export async function DELETE(request: Request, context: RoadmapContext) {
  return withRepository(request, async (repo) => {
    await repo.deleteRoadmap((await context.params).id);
  });
}
