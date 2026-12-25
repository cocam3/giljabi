import { z } from "zod";
import { profileSchema, roadmapSchema, type Profile } from "@/lib/roadmap/schema";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import type { LocalRoadmapRepository } from "@/lib/roadmap/localRepository";

// 기존 id 필드에 저장하는 예시 표시. 제목을 고쳐도 유지하며 별도 스키마는 추가하지 않는다.
export const DEMO_ROADMAP_ID = "giljabi-local-demo-v1";
const DEMO_PROFILE_KEY = "giljabi:demo-profile:v1";
export const demoRoadmapResponseSchema = z.object({ roadmap: roadmapSchema, profile: profileSchema });

export function isDemoRoadmapId(id: string | undefined): boolean {
  return id === DEMO_ROADMAP_ID;
}

export function readDemoProfile(storage: Storage = localStorage): Profile | null {
  const raw = storage.getItem(DEMO_PROFILE_KEY);
  return raw === null ? null : profileSchema.parse(JSON.parse(raw));
}

export async function openDemoRoadmap(
  repository: LocalRoadmapRepository,
  fetchFn: typeof fetch = fetch,
  storage: Storage = localStorage,
): Promise<string> {
  const existing = await repository.getRoadmap(DEMO_ROADMAP_ID);
  if (existing) return existing.id;

  const response = await fetchFn("/api/demo-roadmap", { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error("예시 데이터를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  const parsed = demoRoadmapResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new RoadmapStorageError("invalid");
  const roadmap = roadmapSchema.parse({
    ...parsed.data.roadmap,
    id: DEMO_ROADMAP_ID,
    name: "예시 로드맵 (예시 데이터)",
    isPublic: false,
  });
  // 가상 학생 정보는 실제 기본 정보와 분리한다. clearAll의 giljabi: 키 정리에 포함된다.
  storage.setItem(DEMO_PROFILE_KEY, JSON.stringify(parsed.data.profile));
  await repository.saveRoadmap(roadmap);
  if (repository.getLoadReport().storageUnavailable) throw new RoadmapStorageError("unavailable");
  return roadmap.id;
}
