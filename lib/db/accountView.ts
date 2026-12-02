import { z } from "zod";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap";

export type AccountStatus = {
  status: "loading" | "loggedOut" | "loggedIn" | "unavailable";
  isAdmin: boolean;
  devMode: boolean;
};

const meSchema = z.object({ loggedIn: z.boolean(), isAdmin: z.boolean(), devMode: z.boolean().optional() });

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
