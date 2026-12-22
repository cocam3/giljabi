import { z } from "zod";
import { publicRoadmapIdSchema } from "@/lib/db/publicRoadmaps";

const storageKey = "giljabi:imported-public-roadmap-ids:v1";
const countedIds = new Set<string>();

// 계정·가져온 내용은 저장하지 않는다. 저장소를 쓸 수 없어도 현재 탭에서는 중복 집계를 막는다.
export function recordImportOnce(id: string): void {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) {
      const parsed = z.array(publicRoadmapIdSchema).safeParse(JSON.parse(raw));
      if (parsed.success) for (const known of parsed.data) countedIds.add(known);
      else console.warn("가져온 로드맵 ID 기록을 읽지 못해 현재 탭의 기록을 사용합니다.");
    }
  } catch {
    console.warn("이 기기의 가져오기 집계 기록을 읽지 못해 현재 탭의 기록을 사용합니다.");
  }
  if (countedIds.has(id)) return;
  countedIds.add(id);
  try { localStorage.setItem(storageKey, JSON.stringify([...countedIds])); }
  catch { console.warn("가져오기 집계 기록은 현재 탭에서만 유지됩니다."); }

  // 저장 성공 뒤에 호출한다. 집계 실패는 이미 저장한 복사본에 영향을 주지 않는다.
  void fetch(`/api/roadmaps/${encodeURIComponent(id)}/import`, { method: "POST", keepalive: true, cache: "no-store" })
    .then((response) => { if (response.status !== 204) console.warn("로드맵은 가져왔지만 가져간 수를 반영하지 못했습니다."); })
    .catch(() => { console.warn("로드맵은 가져왔지만 가져간 수를 반영하지 못했습니다."); });
}
