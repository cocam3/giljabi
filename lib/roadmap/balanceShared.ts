import type { Course } from "@/lib/data/schemas";
import { TERM_ORDER } from "./terms";
import type { Roadmap } from "./schema";

/**
 * 두 트랙에 다 있는 과목(공통 과목)을 어느 트랙 전공으로 셀지 정한다 (P-15, 2026-12-27 결정).
 * 학기 순서대로 하나씩, 그때까지 세어진 전공 학점이 적은 트랙에 넣는다. 같으면 1트랙.
 * - `targetIds` 에 든 항목 중 아직 countsFor 가 없는 공통 과목만 바꾼다. 학생이 고른 값은 건드리지 않는다.
 * - 순수 함수: 같은 입력이면 같은 결과. 학교 규정이 아니라 화면 기본값이다.
 */
export function balanceSharedCourses(roadmap: Roadmap, courses: readonly Course[], targetIds?: ReadonlySet<string>): Roadmap {
  if (!roadmap.track2Id) return roadmap;
  const firstRow = (trackId: string, code: string) => courses.find((course) => course.track_id === trackId && course.course_code === code);
  const seen = new Set<string>();
  const sums = { track1: 0, track2: 0 };
  const pending: string[] = [];
  const ordered = [...roadmap.items].sort((a, b) => TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term));
  for (const item of ordered) {
    if (item.kind !== "course" || seen.has(item.courseCode)) continue;
    seen.add(item.courseCode);
    const row1 = firstRow(roadmap.track1Id, item.courseCode);
    const row2 = firstRow(roadmap.track2Id, item.courseCode);
    if (row1 && row2) {
      if (item.countsFor || (targetIds && !targetIds.has(item.id))) {
        const side = item.countsFor ?? "track1";
        sums[side] += (side === "track1" ? row1 : row2).credits;
      } else {
        pending.push(item.id);
      }
    } else if (row1) sums.track1 += row1.credits;
    else if (row2) sums.track2 += row2.credits;
  }
  if (pending.length === 0) return roadmap;
  const decided = new Map<string, "track1" | "track2">();
  for (const id of pending) {
    const item = roadmap.items.find((entry) => entry.id === id);
    if (!item || item.kind !== "course") continue;
    const side = sums.track2 < sums.track1 ? "track2" : "track1";
    const row = firstRow(side === "track1" ? roadmap.track1Id : roadmap.track2Id, item.courseCode);
    sums[side] += row?.credits ?? item.credits;
    decided.set(id, side);
  }
  return {
    ...roadmap,
    items: roadmap.items.map((item) => item.kind === "course" && decided.has(item.id) ? { ...item, countsFor: decided.get(item.id) } : item),
  };
}
