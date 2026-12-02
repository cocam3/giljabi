import type { Course } from "@/lib/data/schemas";
import { TERM_ORDER } from "./terms";
import type { RoadmapItemInput } from "./schema";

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
