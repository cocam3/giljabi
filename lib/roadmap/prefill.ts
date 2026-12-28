import type { Course } from "@/lib/data/schemas";
import { TERM_ORDER } from "./terms";
import { roadmapSchema, type Roadmap, type RoadmapItem, type RoadmapItemInput } from "./schema";
import { MAX_ROADMAP_ITEMS } from "./limits";
import { balanceSharedCourses } from "./balanceShared";

const SHARED_NOTE = " 공통 과목은 학점이 적은 트랙에 하나씩 나눠 셌어요(과목 메뉴에서 바꿀 수 있어요).";

export function recommendedCourseItems(
  courses: readonly Course[],
  trackId: string,
  makeId: () => string,
): RoadmapItemInput[] {
  const seen = new Set<string>();
  return courses
    .filter((course) => course.track_id === trackId)
    .filter((course) => {
      if (seen.has(course.course_code)) return false;
      seen.add(course.course_code);
      return true;
    })
    .map((course) => ({
      id: makeId(),
      kind: "course" as const,
      term: `${course.year}-${course.semester}` as RoadmapItemInput["term"],
      completed: false,
      courseCode: course.course_code,
      courseName: course.course_name,
      credits: course.credits,
      trackId: course.track_id,
    }))
    .sort((a, b) => TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term));
}

export function recommendedCourseItemsForTracks(
  courses: readonly Course[],
  trackIds: readonly (string | null)[],
  makeId: () => string,
): RoadmapItemInput[] {
  const seen = new Set<string>();
  return trackIds.flatMap((trackId) => {
    if (!trackId) return [];
    // 먼저 고른 트랙의 행과 권장 학기를 유지한다.
    const selected = courses.filter((course) => {
      if (course.track_id !== trackId || seen.has(course.course_code)) return false;
      seen.add(course.course_code);
      return true;
    });
    return recommendedCourseItems(selected, trackId, makeId);
  });
}

export function prefillRecommendedCourses(
  roadmap: Roadmap,
  courses: readonly Course[],
  makeId: () => string,
) {
  const inputs = recommendedCourseItemsForTracks(courses, [roadmap.track1Id, roadmap.track2Id], makeId);
  const existing = new Set(roadmap.items.flatMap((item) => item.kind === "course" ? [item.courseCode] : []));
  const candidates = inputs.filter((item) => item.kind === "course" && !existing.has(item.courseCode));
  const added = candidates.slice(0, Math.max(0, MAX_ROADMAP_ITEMS - roadmap.items.length));
  const track1Codes = new Set(courses.filter((course) => course.track_id === roadmap.track1Id).map((course) => course.course_code));
  const track2Codes = new Set(courses.filter((course) => course.track_id === roadmap.track2Id).map((course) => course.course_code));
  const counts = { track1: 0, track2: 0, shared: 0 };
  for (const item of added) {
    if (item.kind !== "course") continue;
    if (track1Codes.has(item.courseCode) && track2Codes.has(item.courseCode)) counts.shared++;
    else if (track1Codes.has(item.courseCode)) counts.track1++;
    else counts.track2++;
  }
  const skippedCount = candidates.length - added.length;
  const missingTrackIds = [roadmap.track1Id, roadmap.track2Id]
    .filter((id): id is string => id !== null && !courses.some((course) => course.track_id === id));
  const sharedNote = counts.shared > 0 ? SHARED_NOTE : "";
  const summary = `권장 과목을 모두 넣었어요: 1트랙 ${counts.track1}개 · 2트랙 ${counts.track2}개 · 두 트랙 공통 ${counts.shared}개.${sharedNote}`;
  const limitNotice = skippedCount > 0
    ? `항목은 ${MAX_ROADMAP_ITEMS}개까지 저장할 수 있어 ${skippedCount}개는 넣지 않았어요.` : "";
  const missingNotice = missingTrackIds.length > 0 ? "교육과정 데이터가 없는 트랙의 과목은 채우지 못했어요." : "";
  const filled = roadmapSchema.parse({ ...roadmap, items: [...roadmap.items, ...added] });
  const balanced = balanceSharedCourses(filled, courses, new Set(added.flatMap((item) => item.id ? [item.id] : [])));
  return {
    roadmap: roadmapSchema.parse(balanced),
    counts, skippedCount, missingTrackIds,
    message: [summary, limitNotice, missingNotice].filter(Boolean).join(" "),
  };
}

/** 찾다에서 [추천 1·2위로 로드맵 만들기]로 채워 온 편집 화면의 안내. */
export function findPrefillText(items: readonly RoadmapItem[]): string {
  const hasShared = items.some((item) => item.kind === "course" && item.countsFor !== undefined);
  return `추천 1·2위 트랙의 권장 과목을 넣었어요.${hasShared ? SHARED_NOTE : ""}`;
}

/** 채운 뒤 안내의 학점 문장 (P-16, 2026-12-28 결정). 지금 학점으로 불러야 과목을 뺀 뒤에도 숫자가 맞는다. */
export function prefillCreditNote(total: number, required: number | null): string {
  const trim = "듣지 않을 과목을 빼면서 내 계획으로 맞추세요.";
  if (required === null) return `지금 ${total}학점이에요. ${trim}`;
  const now = `지금 ${total}학점이고 졸업에는 ${required}학점이 필요해요.`;
  // 필요한 학점까지 줄었으면 더 빼라고 하지 않는다.
  return total > required ? `${now} ${trim}` : now;
}
