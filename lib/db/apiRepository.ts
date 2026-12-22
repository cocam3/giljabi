import { z } from "zod";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { nonCreditChecksSchema, profileSchema, roadmapSchema } from "@/lib/roadmap/schema";

const listSchema = z.object({ roadmaps: z.array(roadmapSchema), primaryRoadmapId: z.string().min(1).nullable() });
const errorSchema = z.object({ code: z.enum(["invalid", "not_found", "quota", "unavailable", "unauthorized", "limit"]) });

export function createApiRepository(fetchFn: typeof fetch = fetch): RoadmapRepository {
  const pendingOperations = new Map<string, Promise<void>>();
  async function enqueueRoadmapOperation(id: string, operation: () => Promise<void>): Promise<void> {
    const previous = pendingOperations.get(id) ?? Promise.resolve();
    const running = previous.then(operation);
    // 뒤 저장·삭제는 앞 작업의 성공·실패와 관계없이 차례를 기다린다.
    const settled = running.then(() => {}, () => {});
    pendingOperations.set(id, settled);
    try { await running; }
    finally { if (pendingOperations.get(id) === settled) pendingOperations.delete(id); }
  }

  async function request(path: string, method = "GET", body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetchFn(`/api/me${path}`, {
        method, credentials: "same-origin", cache: "no-store",
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
    } catch { throw new RoadmapStorageError("unavailable"); }
    if (!response.ok) {
      if (response.status === 401) throw new RoadmapStorageError("unauthorized");
      let value: unknown;
      try { value = await response.json(); } catch { throw new RoadmapStorageError("unavailable"); }
      const error = errorSchema.safeParse(value);
      throw new RoadmapStorageError(error.success ? error.data.code : "unavailable");
    }
    return response;
  }

  async function read<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await request(path);
    let value: unknown;
    try { value = await response.json(); } catch { throw new RoadmapStorageError("unavailable"); }
    const result = schema.safeParse(value);
    if (!result.success) throw new RoadmapStorageError("invalid");
    return result.data;
  }

  const roadmapPath = (id: string) => `/roadmaps/${encodeURIComponent(id)}`;
  return {
    getProfile: () => read("/profile", profileSchema.nullable()),
    async saveProfile(profile) { await request("/profile", "PUT", profile); },
    async listRoadmaps() { return (await read("/roadmaps", listSchema)).roadmaps; },
    getRoadmap: (id) => read(roadmapPath(id), roadmapSchema.nullable()),
    async saveRoadmap(roadmap) {
      const result = roadmapSchema.safeParse(roadmap);
      if (!result.success) throw new RoadmapStorageError("invalid");
      const id = result.data.id;
      await enqueueRoadmapOperation(id, async () => { await request(roadmapPath(id), "PUT", result.data); });
    },
    async deleteRoadmap(id) {
      await enqueueRoadmapOperation(id, async () => { await request(roadmapPath(id), "DELETE"); });
    },
    async getPrimaryRoadmapId() { return (await read("/roadmaps", listSchema)).primaryRoadmapId; },
    async setPrimaryRoadmap(id) { await request(`${roadmapPath(id)}/primary`, "POST"); },
    getNonCreditChecks: () => read("/non-credit-checks", nonCreditChecksSchema),
    async setNonCreditCheck(ruleId, done) { await request("/non-credit-checks", "PUT", { ruleId, done }); },
    async clearAll() { await request("/data", "DELETE"); },
  };
}
