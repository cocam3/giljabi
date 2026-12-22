import { publicRoadmapFilterSchema } from "@/lib/db/publicRoadmaps";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { json } from "../me/_shared";
import { withPublicRepository } from "./_shared";

export async function GET(request: Request) {
  return withPublicRepository(request, async (repository) => {
    const params = new URL(request.url).searchParams;
    const allowed = new Set(["trackA", "trackB", "career", "type", "offset"]);
    if ([...params.keys()].some((key) => !allowed.has(key) || params.getAll(key).length !== 1)) throw new RoadmapStorageError("invalid");
    const offset = params.get("offset");
    if (offset && !/^\d+$/.test(offset)) throw new RoadmapStorageError("invalid");
    const result = publicRoadmapFilterSchema.safeParse({
      trackA: params.get("trackA") ?? undefined, trackB: params.get("trackB") ?? undefined,
      career: params.get("career") ?? undefined, type: params.get("type") || undefined,
      offset: offset ? Number(offset) : 0, limit: 20,
    });
    if (!result.success) throw new RoadmapStorageError("invalid");
    return json(await repository.list(result.data));
  });
}
