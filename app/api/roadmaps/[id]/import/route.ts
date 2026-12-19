import type { RoadmapContext } from "../../../me/_shared";
import { publicId, withPublicRepository } from "../../_shared";

export async function POST(request: Request, context: RoadmapContext) {
  return withPublicRepository(request, async (repository) => { await repository.recordImport(await publicId(context)); });
}
