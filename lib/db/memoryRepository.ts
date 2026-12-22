import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { exceedsLimit } from "@/lib/roadmap/limits";
import { profileSchema, roadmapSchema, storedDataSchema, type Roadmap, type StoredData } from "@/lib/roadmap/schema";
import { DEV_USER_IDS } from "./devAuth";
import { getBackendMode } from "./mode";

export type MemoryStore = Map<string, StoredData>;

const memoryGlobal = globalThis as typeof globalThis & {
  giljabiMemoryStore?: MemoryStore;
  giljabiDemoInitializations?: WeakMap<MemoryStore, Promise<void>>;
};
export const defaultStore = () => memoryGlobal.giljabiMemoryStore ??= new Map<string, StoredData>();
const emptyData = (): StoredData => ({ version: 1, profile: null, roadmaps: [], primaryRoadmapId: null, nonCreditChecks: {} });
const sortRoadmaps = (roadmaps: Roadmap[]) => [...roadmaps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

function initializeDemo(store: MemoryStore, reset = false): Promise<void> {
  // 배포 빌드에서 예시 모듈과 개발 fixtures 의존성이 함께 제거되게 한다.
  if (process.env.NODE_ENV === "development") {
    if (getBackendMode() !== "dev") return Promise.resolve();
    const initializations = memoryGlobal.giljabiDemoInitializations ??= new WeakMap();
    const previous = initializations.get(store);
    if (previous && !reset) return previous;
    // 초기화 중의 조회·수정과 재로그인 초기화를 같은 큐에서 순서대로 처리한다.
    const pending = (previous ?? Promise.resolve()).then(async () => {
      if (!reset && store.has(DEV_USER_IDS.demo)) return;
      const [{ generateDemoData }, { loadDemoRules }] = await Promise.all([
        import("./demo/generate"),
        import("./demo/loadDevRules"),
      ]);
      const rules = await loadDemoRules();
      const { profile, roadmap } = generateDemoData(rules, {
        seed: 20261215, now: new Date("2026-12-15T00:00:00.000Z"),
      }).scenarios["second-year-undecided"];
      store.set(DEV_USER_IDS.demo, storedDataSchema.parse({ ...emptyData(), profile, roadmaps: [roadmap], primaryRoadmapId: roadmap.id }));
    });
    // 동적 import가 시작되기 전에 등록해 동시 요청이 같은 promise를 기다린다.
    initializations.set(store, pending);
    // 오류는 호출자에게 전파하되 다음 요청에서 재시도할 수 있게 한다.
    void pending.catch(() => { if (initializations.get(store) === pending) initializations.delete(store); });
    return pending;
  }
  return Promise.resolve();
}

export async function resetDemoMemoryStore(store: MemoryStore = defaultStore()): Promise<void> {
  await initializeDemo(store, true);
}

export function createMemoryRepository(userId: string, options: { store?: MemoryStore; now?: () => Date } = {}): RoadmapRepository {
  // 기본 저장소는 HMR에도 유지되지만 서버를 다시 켜면 사라진다.
  const store = options.store ?? defaultStore();
  // 로컬 저장소처럼 입력의 시각을 그대로 저장한다. now는 백업 시각이 필요한 로컬과 API를 맞추기 위한 옵션이다.
  const ready = () => userId === DEV_USER_IDS.demo ? initializeDemo(store) : Promise.resolve();
  const read = (): StoredData => structuredClone(store.get(userId) ?? emptyData());
  const commit = (next: StoredData): void => {
    store.set(userId, structuredClone(storedDataSchema.parse(next)));
  };

  return {
    async getProfile() { await ready(); return read().profile; },
    async saveProfile(profile) {
      const result = profileSchema.safeParse(profile);
      if (!result.success) throw new RoadmapStorageError("invalid");
      await ready();
      commit({ ...read(), profile: result.data });
    },
    async listRoadmaps() { await ready(); return sortRoadmaps(read().roadmaps); },
    async getRoadmap(id) { await ready(); return read().roadmaps.find((roadmap) => roadmap.id === id) ?? null; },
    async saveRoadmap(roadmap) {
      const result = roadmapSchema.safeParse(roadmap);
      if (!result.success) throw new RoadmapStorageError("invalid");
      await ready();
      const data = read();
      const saved = result.data;
      const previous = data.roadmaps.find((entry) => entry.id === saved.id);
      const exists = previous !== undefined;
      if (exceedsLimit({ exists, roadmapCount: data.roadmaps.length, previousItemCount: previous?.items.length ?? 0, nextItemCount: saved.items.length })) {
        throw new RoadmapStorageError("limit");
      }
      const roadmaps = exists ? data.roadmaps.map((entry) => entry.id === saved.id ? saved : entry) : [...data.roadmaps, saved];
      commit({ ...data, roadmaps, primaryRoadmapId: data.primaryRoadmapId ?? saved.id });
    },
    async deleteRoadmap(id) {
      await ready();
      const data = read();
      const roadmaps = data.roadmaps.filter((roadmap) => roadmap.id !== id);
      if (roadmaps.length === data.roadmaps.length) return;
      const primaryRoadmapId = data.primaryRoadmapId === id ? sortRoadmaps(roadmaps)[0]?.id ?? null : data.primaryRoadmapId;
      commit({ ...data, roadmaps, primaryRoadmapId });
    },
    async getPrimaryRoadmapId() { await ready(); return read().primaryRoadmapId; },
    async setPrimaryRoadmap(id) {
      await ready();
      const data = read();
      if (!data.roadmaps.some((roadmap) => roadmap.id === id)) throw new RoadmapStorageError("not_found");
      commit({ ...data, primaryRoadmapId: id });
    },
    async getNonCreditChecks() { await ready(); return read().nonCreditChecks; },
    async setNonCreditCheck(ruleId, done) {
      const key = ruleId.trim();
      if (!key || typeof done !== "boolean") throw new RoadmapStorageError("invalid");
      await ready();
      const data = read();
      commit({ ...data, nonCreditChecks: { ...data.nonCreditChecks, [key]: done } });
    },
    async clearAll() {
      await ready();
      // 빈 상태도 저장해 초기화가 끝났다는 사실을 HMR·재조회 뒤에도 보존한다.
      if (userId === DEV_USER_IDS.demo) commit(emptyData());
      else store.delete(userId);
    },
  };
}
