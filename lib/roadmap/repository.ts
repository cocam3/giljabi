import type { NonCreditChecks, Profile, Roadmap } from "./schema";
import { MAX_ROADMAPS, MAX_ROADMAP_ITEMS } from "./limits";

export type RoadmapStorageErrorCode = "invalid" | "not_found" | "quota" | "unavailable" | "unauthorized" | "limit";

export class RoadmapStorageError extends Error {
  readonly code: RoadmapStorageErrorCode;

  constructor(code: RoadmapStorageErrorCode, message?: string) {
    const defaults: Record<RoadmapStorageErrorCode, string> = {
      limit: `로드맵은 ${MAX_ROADMAPS}개까지, 로드맵 하나에 항목은 ${MAX_ROADMAP_ITEMS}개까지 저장할 수 있어요.`,
      invalid: "저장할 정보의 형식이 올바르지 않습니다.",
      not_found: "선택한 로드맵을 찾을 수 없습니다.",
      quota: "저장 공간이 부족해 정보를 저장하지 못했습니다.",
      unavailable: "지금은 정보를 저장하거나 불러올 수 없습니다. 잠시 뒤 다시 시도해 주세요.",
      unauthorized: "로그인이 풀렸습니다. 다시 로그인해 주세요.",
    };
    super(message ?? defaults[code]);
    this.name = "RoadmapStorageError";
    this.code = code;
  }
}

// 처음 저장한 로드맵이 대표가 된다. 대표를 지우면 updatedAt이 가장 최근인 로드맵을 대표로 정하고, 없으면 null이다.
export interface RoadmapRepository {
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;
  listRoadmaps(): Promise<Roadmap[]>;
  getRoadmap(id: string): Promise<Roadmap | null>;
  saveRoadmap(roadmap: Roadmap): Promise<void>;
  deleteRoadmap(id: string): Promise<void>;
  getPrimaryRoadmapId(): Promise<string | null>;
  setPrimaryRoadmap(id: string): Promise<void>;
  getNonCreditChecks(): Promise<NonCreditChecks>;
  setNonCreditCheck(ruleId: string, done: boolean): Promise<void>;
  clearAll(): Promise<void>;
}
