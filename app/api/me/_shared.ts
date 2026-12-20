import { connection } from "next/server";
import { z } from "zod";
import { getCurrentUserId } from "@/lib/db/auth";
import { getBackendMode } from "@/lib/db/mode";
import { getServerRoadmapRepository } from "@/lib/db/repository";
import { RoadmapStorageError, type RoadmapRepository, type RoadmapStorageErrorCode } from "@/lib/roadmap/repository";

export const headers = { "Cache-Control": "no-store" };
const bodyLimit = 200 * 1024;
export const errorStatus: Record<RoadmapStorageErrorCode, number> = {
  invalid: 400, not_found: 404, quota: 413, unavailable: 503, unauthorized: 401, limit: 409,
};

export type RoadmapContext = { params: Promise<{ id: string }> };

export function json(value: unknown): Response {
  return Response.json(value, { headers });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: message, code }, { status, headers });
}

// Content-Length가 없거나 실제보다 작아도 스트림의 실제 바이트 수로 제한한다.
export async function readBody(request: Request): Promise<string> {
  if (Number(request.headers.get("content-length")) > bodyLimit) throw new RoadmapStorageError("quota");
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > bodyLimit) {
        await reader.cancel();
        throw new RoadmapStorageError("quota");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export function parseBody<T>(body: string, schema: z.ZodType<T>): T {
  let value: unknown;
  try { value = JSON.parse(body); } catch { throw new RoadmapStorageError("invalid"); }
  const result = schema.safeParse(value);
  if (!result.success) throw new RoadmapStorageError("invalid");
  return result.data;
}

export function checkOrigin(request: Request): Response | null {
  const writing = ["PUT", "POST", "DELETE"].includes(request.method);
  const origin = request.headers.get("origin");
  // Origin 없는 curl 등은 허용하고, 브라우저가 보낸 다른 출처는 거절한다.
  return writing && origin !== null && origin !== new URL(request.url).origin
    ? errorResponse(403, "forbidden", "같은 사이트에서만 변경할 수 있어요") : null;
}

export async function withRepository(
  request: Request,
  action: (repository: RoadmapRepository, body: string) => Promise<Response | void>,
): Promise<Response> {
  // 키 없는 빌드의 503도 정적 응답으로 저장되지 않게 한다.
  await connection();
  try {
    if (getBackendMode() === "none") throw new RoadmapStorageError("unavailable");
    const userId = await getCurrentUserId();
    if (!userId) return errorResponse(401, "unauthorized", new RoadmapStorageError("unauthorized").message);
    const writing = ["PUT", "POST", "DELETE"].includes(request.method);
    const originError = checkOrigin(request);
    if (originError) return originError;
    const body = writing ? await readBody(request) : "";
    const repository = await getServerRoadmapRepository(userId);
    return await action(repository, body) ?? new Response(null, { status: 204, headers });
  } catch (error) {
    // 인증·통신 오류의 원문이나 입력 내용을 응답·로그에 넣지 않는다.
    const code = error instanceof RoadmapStorageError ? error.code : "unavailable";
    if (!(error instanceof RoadmapStorageError)) console.error("ROADMAP_API_UNAVAILABLE");
    return errorResponse(errorStatus[code], code, new RoadmapStorageError(code).message);
  }
}
