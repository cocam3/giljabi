import { connection } from "next/server";
import { getServerPublicRoadmapRepository } from "@/lib/db/publicRepository";
import { publicRoadmapIdSchema, type PublicRoadmapRepository } from "@/lib/db/publicRoadmaps";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { checkOrigin, errorResponse, errorStatus, headers, readBody, type RoadmapContext } from "../me/_shared";

export async function publicId(context: RoadmapContext): Promise<string> {
  const result = publicRoadmapIdSchema.safeParse((await context.params).id);
  if (!result.success) throw new RoadmapStorageError("invalid");
  return result.data;
}

export async function withPublicRepository(
  request: Request,
  action: (repository: PublicRoadmapRepository, body: string) => Promise<Response | void>,
): Promise<Response> {
  await connection();
  try {
    const originError = checkOrigin(request);
    if (originError) return originError;
    const body = request.method === "POST" ? await readBody(request) : "";
    const repository = await getServerPublicRoadmapRepository();
    return await action(repository, body) ?? new Response(null, { status: 204, headers });
  } catch (error) {
    const code = error instanceof RoadmapStorageError ? error.code : "unavailable";
    if (!(error instanceof RoadmapStorageError)) console.error("PUBLIC_ROADMAP_API_UNAVAILABLE");
    return errorResponse(errorStatus[code], code, new RoadmapStorageError(code).message);
  }
}
