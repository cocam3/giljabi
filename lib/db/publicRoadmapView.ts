import type { Course } from "@/lib/data/schemas";
import { roadmapSchema, type Roadmap, type RoadmapItem } from "@/lib/roadmap/schema";
import { isSeasonalTerm } from "@/lib/roadmap/terms";
import type { PublicRoadmap, PublicRoadmapItem } from "./publicRoadmaps";

type PublicCourse = Extract<PublicRoadmapItem, { kind: "course" }>;

function findCourse(source: PublicRoadmap, item: PublicCourse, courses: readonly Course[]) {
  return courses.find((course) => course.course_code === item.courseCode && course.track_id === item.trackId)
    ?? courses.find((course) => course.course_code === item.courseCode
      && course.track_id !== item.trackId
      && (course.track_id === source.track1Id || course.track_id === source.track2Id));
}

export function coursesToCheck(source: PublicRoadmap, courses: readonly Course[]): PublicCourse[] {
  return source.items.filter((item): item is PublicCourse => item.kind === "course" && !findCourse(source, item, courses));
}

export function importPublicRoadmap(source: PublicRoadmap, courses: readonly Course[], makeId: () => string, now: Date): Roadmap {
  let name = "";
  for (const character of `가져온 로드맵${source.career ? ` · ${source.career}` : ""}`) {
    if (name.length + character.length > 40) break;
    name += character;
  }
  const id = makeId();
  const items = source.items.map((item): RoadmapItem => {
    const common = { id: makeId(), term: item.term, completed: false };
    switch (item.kind) {
      case "course": {
        const course = findCourse(source, item, courses);
        return { ...common, kind: "course", courseCode: item.courseCode,
          trackId: course?.track_id ?? item.trackId, courseName: course?.course_name ?? item.name, credits: course?.credits ?? 0 };
      }
      case "otherCourse": return { ...common, kind: item.kind, name: item.name, credits: 0,
        memo: "학점을 확인해 주세요. 가져온 로드맵에는 학점이 없어요." };
      case "extracurricular": return { ...common, kind: item.kind, name: item.name, programId: item.programId };
      case "academic": return { ...common, kind: item.kind, name: item.name, mdId: item.mdId };
      case "external": return { ...common, kind: item.kind, name: item.name, category: item.category };
    }
  });
  return roadmapSchema.parse({
    id, name, track1Id: source.track1Id, track2Id: source.track2Id, career: source.career,
    showSeasonal: source.showSeasonal || source.items.some((item) => isSeasonalTerm(item.term)),
    items, fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })), isPublic: false,
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
  });
}
