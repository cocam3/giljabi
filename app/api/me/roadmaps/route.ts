import { json, withRepository } from "../_shared";

export async function GET(request: Request) {
  return withRepository(request, async (repo) => {
    const [roadmaps, primaryRoadmapId] = await Promise.all([repo.listRoadmaps(), repo.getPrimaryRoadmapId()]);
    return json({ roadmaps, primaryRoadmapId });
  });
}
