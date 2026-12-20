import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { json, type RoadmapContext } from "../../me/_shared";
import { publicId, withPublicRepository } from "../_shared";

export async function GET(request: Request, context: RoadmapContext) {
  return withPublicRepository(request, async (repository) => {
    const roadmap = await repository.get(await publicId(context));
    if (!roadmap) throw new RoadmapStorageError("not_found");
    return json(roadmap);
  });
}
