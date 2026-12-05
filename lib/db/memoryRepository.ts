import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { profileSchema, roadmapSchema, storedDataSchema, type Roadmap, type StoredData } from "@/lib/roadmap/schema";

export type MemoryStore = Map<string, StoredData>;

const memoryGlobal = globalThis as typeof globalThis & { giljabiMemoryStore?: MemoryStore };
const emptyData = (): StoredData => ({ version: 1, profile: null, roadmaps: [], primaryRoadmapId: null, nonCreditChecks: {} });
const sortRoadmaps = (roadmaps: Roadmap[]) => [...roadmaps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export function createMemoryRepository(userId: string, options: { store?: MemoryStore; now?: () => Date } = {}): RoadmapRepository {
  // 기본 저장소는 HMR에도 유지되지만 서버를 다시 켜면 사라진다.
  const store = options.store ?? (memoryGlobal.giljabiMemoryStore ??= new Map<string, StoredData>());
  // 로컬 저장소처럼 입력의 시각을 그대로 저장한다. now는 백업 시각이 필요한 로컬과 API를 맞추기 위한 옵션이다.
  const read = (): StoredData => structuredClone(store.get(userId) ?? emptyData());
  const commit = (next: StoredData): void => {
    store.set(userId, structuredClone(storedDataSchema.parse(next)));
  };

  return {
    async getProfile() { return read().profile; },
    async saveProfile(profile) {
      const result = profileSchema.safeParse(profile);
      if (!result.success) throw new RoadmapStorageError("invalid");
      commit({ ...read(), profile: result.data });
    },
    async listRoadmaps() { return sortRoadmaps(read().roadmaps); },
    async getRoadmap(id) { return read().roadmaps.find((roadmap) => roadmap.id === id) ?? null; },
    async saveRoadmap(roadmap) {
      const result = roadmapSchema.safeParse(roadmap);
      if (!result.success) throw new RoadmapStorageError("invalid");
      const data = read();
      const saved = result.data;
      const exists = data.roadmaps.some((entry) => entry.id === saved.id);
      const roadmaps = exists ? data.roadmaps.map((entry) => entry.id === saved.id ? saved : entry) : [...data.roadmaps, saved];
      commit({ ...data, roadmaps, primaryRoadmapId: data.primaryRoadmapId ?? saved.id });
    },
    async deleteRoadmap(id) {
      const data = read();
      const roadmaps = data.roadmaps.filter((roadmap) => roadmap.id !== id);
      if (roadmaps.length === data.roadmaps.length) return;
      const primaryRoadmapId = data.primaryRoadmapId === id ? sortRoadmaps(roadmaps)[0]?.id ?? null : data.primaryRoadmapId;
      commit({ ...data, roadmaps, primaryRoadmapId });
    },
    async getPrimaryRoadmapId() { return read().primaryRoadmapId; },
    async setPrimaryRoadmap(id) {
      const data = read();
      if (!data.roadmaps.some((roadmap) => roadmap.id === id)) throw new RoadmapStorageError("not_found");
      commit({ ...data, primaryRoadmapId: id });
    },
    async getNonCreditChecks() { return read().nonCreditChecks; },
    async setNonCreditCheck(ruleId, done) {
      const key = ruleId.trim();
      if (!key || typeof done !== "boolean") throw new RoadmapStorageError("invalid");
      const data = read();
      commit({ ...data, nonCreditChecks: { ...data.nonCreditChecks, [key]: done } });
    },
    async clearAll() { store.delete(userId); },
  };
}
