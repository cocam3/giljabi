import { withRepository, type RoadmapContext } from "../../../_shared";

export async function POST(request: Request, context: RoadmapContext) {
  return withRepository(request, async (repo) => {
    await repo.setPrimaryRoadmap((await context.params).id);
  });
}
