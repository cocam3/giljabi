import { z } from "zod";
import { reportReasonSchema } from "@/lib/db/publicRoadmaps";
import { parseBody, type RoadmapContext } from "../../../me/_shared";
import { publicId, withPublicRepository } from "../../_shared";

const reportSchema = z.strictObject({ reason: reportReasonSchema });

export async function POST(request: Request, context: RoadmapContext) {
  return withPublicRepository(request, async (repository, body) => {
    const { reason } = parseBody(body, reportSchema);
    await repository.report(await publicId(context), reason);
  });
}
