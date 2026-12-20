import { z } from "zod";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap";
import { RoadmapStorageError } from "@/lib/roadmap/repository";

export type AccountStatus = {
  status: "loading" | "loggedOut" | "loggedIn" | "unavailable";
  isAdmin: boolean;
  devMode: boolean;
  unavailableReason?: "notConfigured";
};

const meSchema = z.object({ loggedIn: z.boolean(), isAdmin: z.boolean(), devMode: z.boolean().optional() });

export const ACCOUNT_UNAVAILABLE_MESSAGE = "지금은 계정에 연결할 수 없어요. 이 기기에 저장하며 계속 쓸 수 있어요. 지금 고친 내용은 이 기기에만 남고 계정에는 올라가지 않아요.";

export function meResponseToStatus(response: unknown): AccountStatus {
  const parsed = meSchema.safeParse(response);
  if (!parsed.success) return { status: "unavailable", isAdmin: false, devMode: false };
  return {
    status: parsed.data.loggedIn ? "loggedIn" : "loggedOut",
    isAdmin: parsed.data.loggedIn && parsed.data.isAdmin,
    devMode: parsed.data.devMode === true,
  };
}

export function copyRoadmap(roadmap: Roadmap, makeId: () => string, now: Date): Roadmap {
  const suffix = " 복사본";
  let name = "";
  // 스키마의 40자 제한 안에서 이모지의 서로게이트 쌍을 자르지 않는다.
  for (const character of roadmap.name) {
    if (name.length + character.length > 40 - suffix.length) break;
    name += character;
  }
  return roadmapSchema.parse({
    ...roadmap, id: makeId(), name: name + suffix, isPublic: false,
    items: roadmap.items.map((item) => ({ ...item, id: makeId() })),
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  });
}

export function countUploadRoadmaps(localRoadmaps: readonly Roadmap[], accountRoadmaps: readonly Roadmap[]): number {
  const knownIds = new Set(accountRoadmaps.map((roadmap) => roadmap.id));
  return new Set(localRoadmaps.filter((roadmap) => !knownIds.has(roadmap.id)).map((roadmap) => roadmap.id)).size;
}

export function accountErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof RoadmapStorageError && cause.code === "unauthorized") {
    return "로그인이 풀렸어요. 다시 로그인해 주세요";
  }
  return fallback;
}

export function uploadErrorMessage(cause: unknown, uploaded: number): string {
  return accountErrorMessage(cause, `${uploaded}개를 올린 뒤 완료하지 못했어요. 다시 누르면 이미 올린 로드맵은 건너뛰어요.`);
}

export function planUpload(
  localRoadmaps: readonly Roadmap[], accountRoadmaps: readonly Roadmap[],
  makeId: () => string = () => crypto.randomUUID(),
): { toUpload: Roadmap[]; skipped: number } {
  const knownIds = new Set(accountRoadmaps.map((roadmap) => roadmap.id));
  const toUpload: Roadmap[] = [];
  let skipped = 0;
  for (const roadmap of localRoadmaps) {
    if (knownIds.has(roadmap.id)) { skipped += 1; continue; }
    knownIds.add(roadmap.id);
    toUpload.push(roadmapSchema.parse({
      ...roadmap, id: z.uuid().safeParse(roadmap.id).success ? roadmap.id : makeId(), isPublic: false,
      items: roadmap.items.map((item) => ({ ...item, id: z.uuid().safeParse(item.id).success ? item.id : makeId() })),
    }));
  }
  return { toUpload, skipped };
}
