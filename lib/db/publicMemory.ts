import { RoadmapStorageError } from "@/lib/roadmap/repository";
import type { Roadmap, RoadmapItem } from "@/lib/roadmap/schema";
import { defaultStore, type MemoryStore } from "./memoryRepository";
import { getBackendMode } from "./mode";
import {
  normalizePublicRoadmapFilter, publicRoadmapListSchema, publicRoadmapSchema, reportReasonSchema,
  type PublicRoadmapItem, type PublicRoadmapRepository, type PublicRoadmapSummary, type ReportReason,
} from "./publicRoadmaps";

type Example = { roadmap: Roadmap; copyCount: number };
export interface PublicMemoryState {
  examples?: Promise<Example[]>;
  importCounts: Map<string, number>;
  reports: Map<string, Map<ReportReason, number>>;
  hiddenIds: Set<string>;
}
export const createPublicMemoryState = (): PublicMemoryState => ({ importCounts: new Map(), reports: new Map(), hiddenIds: new Set() });
const memoryGlobal = globalThis as typeof globalThis & { giljabiPublicMemoryStates?: WeakMap<MemoryStore, PublicMemoryState> };

function defaultState(store: MemoryStore): PublicMemoryState {
  const states = memoryGlobal.giljabiPublicMemoryStates ??= new WeakMap();
  let state = states.get(store);
  if (!state) { state = createPublicMemoryState(); states.set(store, state); }
  return state;
}

async function examples(state: PublicMemoryState): Promise<Example[]> {
  // 이 조건 안의 동적 import만 배포 빌드의 의존성 추적에서 제외된다.
  if (process.env.NODE_ENV === "development") {
    if (getBackendMode() !== "dev") return [];
    if (!state.examples) {
      state.examples = (async () => {
        const [{ generateDemoData }, { loadDemoRules }] = await Promise.all([import("./demo/generate"), import("./demo/loadDevRules")]);
        return generateDemoData(await loadDemoRules(), { seed: 20261215, now: new Date("2026-12-15T00:00:00.000Z") }).publicRoadmaps;
      })();
      const pending = state.examples;
      // 호출자에게 오류를 전파하고 다음 요청에서 재시도한다.
      void pending.catch(() => { if (state.examples === pending) state.examples = undefined; });
    }
    return state.examples;
  }
  return [];
}

function publicItem(item: RoadmapItem): PublicRoadmapItem {
  switch (item.kind) {
    case "course": return { term: item.term, kind: item.kind, name: item.courseName, courseCode: item.courseCode, trackId: item.trackId };
    case "otherCourse": return { term: item.term, kind: item.kind, name: item.name };
    case "extracurricular": return { term: item.term, kind: item.kind, name: item.name, ...(item.programId === undefined ? {} : { programId: item.programId }) };
    case "academic": return { term: item.term, kind: item.kind, name: item.name, ...(item.mdId === undefined ? {} : { mdId: item.mdId }) };
    case "external": return { term: item.term, kind: item.kind, name: item.name, category: item.category };
  }
}

export function createPublicMemoryRepository(userId: string | null = null, options: { store?: MemoryStore; state?: PublicMemoryState } = {}): PublicRoadmapRepository {
  const store = options.store ?? defaultStore();
  const state = options.state ?? defaultState(store);
  const entries = async () => [
    ...Array.from(store, ([ownerId, data]) => data.roadmaps.map((roadmap) => ({ ownerId, roadmap, isExample: false, copyCount: 0 }))).flat(),
    ...(await examples(state)).map(({ roadmap, copyCount }) => ({ ownerId: null, roadmap, isExample: true, copyCount })),
  ];
  type Entry = Awaited<ReturnType<typeof entries>>[number];
  const visible = (entry: Entry) => entry.roadmap.isPublic && !state.hiddenIds.has(entry.roadmap.id);
  const imports = (entry: Entry) => state.importCounts.get(entry.roadmap.id) ?? entry.copyCount;
  const summary = (entry: Entry): PublicRoadmapSummary => ({
    id: entry.roadmap.id, isExample: entry.isExample, track1Id: entry.roadmap.track1Id, track2Id: entry.roadmap.track2Id,
    career: entry.roadmap.career, termCount: new Set(entry.roadmap.items.map((item) => item.term)).size, importCount: imports(entry),
  });
  return {
    async list(input) {
      const filter = normalizePublicRoadmapFilter(input);
      const filtered = (await entries()).filter((entry) => {
        const r = entry.roadmap;
        const tracks = [r.track1Id, r.track2Id];
        return visible(entry) && r.items.length > 0
          && (!filter.trackA || tracks.includes(filter.trackA)) && (!filter.trackB || tracks.includes(filter.trackB))
          && (!filter.career || r.career.toLowerCase().includes(filter.career.toLowerCase()))
          && (filter.type === undefined || entry.isExample === (filter.type === "example"));
      });
      filtered.sort((a, b) => imports(b) - imports(a)
        || Date.parse(b.roadmap.updatedAt) - Date.parse(a.roadmap.updatedAt)
        || (a.roadmap.id < b.roadmap.id ? -1 : a.roadmap.id > b.roadmap.id ? 1 : 0));
      return publicRoadmapListSchema.parse({ roadmaps: filtered.slice(filter.offset, filter.offset + filter.limit).map(summary), total: filtered.length });
    },
    async get(id) {
      const entry = (await entries()).find((entry) => entry.roadmap.id === id && visible(entry) && entry.roadmap.items.length > 0);
      if (!entry) return null;
      const r = entry.roadmap;
      return publicRoadmapSchema.parse({
        id: r.id, isExample: entry.isExample, track1Id: r.track1Id, track2Id: r.track2Id, career: r.career,
        termCount: new Set(r.items.map((item) => item.term)).size, importCount: imports(entry),
        showSeasonal: r.showSeasonal, items: r.items.map(publicItem),
      });
    },
    async recordImport(id) {
      const entry = (await entries()).find((entry) => entry.roadmap.id === id && visible(entry));
      if (entry && (userId === null || entry.ownerId !== userId)) state.importCounts.set(id, imports(entry) + 1);
    },
    async report(id, reason) {
      if (!reportReasonSchema.safeParse(reason).success) throw new RoadmapStorageError("invalid");
      const entry = (await entries()).find((entry) => entry.roadmap.id === id && visible(entry));
      if (!entry) return;
      const counts = state.reports.get(id) ?? new Map<ReportReason, number>();
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
      state.reports.set(id, counts);
    },
  };
}
