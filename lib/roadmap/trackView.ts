import type { Competency, Course, Track } from "@/lib/data/schemas";
import type { NewRoadmapInput } from "./view";

export interface CurriculumTerm {
  year: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  label: string;
  courses: Course[];
}

export function curriculumTerms(courses: readonly Course[], trackId: string): CurriculumTerm[] {
  const order = { 전기: 0, 전필: 1, 전선: 2 };
  return Array.from({ length: 8 }, (_, index) => {
    const year = (Math.floor(index / 2) + 1) as 1 | 2 | 3 | 4;
    const semester = ((index % 2) + 1) as 1 | 2;
    const termCourses = courses
      .filter((course) => course.track_id === trackId && course.year === year && course.semester === semester)
      .map((course, originalIndex) => ({ course, originalIndex }))
      .sort((a, b) => order[a.course.category] - order[b.course.category] || a.originalIndex - b.originalIndex)
      .map(({ course }) => course);
    return { year, semester, label: `${year}학년 ${semester}학기`, courses: termCourses };
  });
}

export function trackCompetencies(competencies: readonly Competency[], trackId: string): Competency[] {
  return competencies.filter((competency) => competency.track_id === trackId);
}

function truncateText(text: string, maxLength: number): string {
  let result = "";
  for (const { segment } of new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)) {
    if (result.length + segment.length > maxLength) break;
    result += segment;
  }
  return result;
}

export function newRoadmapInputForTrack(track: Track): NewRoadmapInput {
  const suffix = " 로드맵";
  const trackName = track.name.trim();
  const name = trackName.length + suffix.length <= 40
    ? `${trackName}${suffix}`
    : `${truncateText(trackName, 40 - suffix.length - 1)}…${suffix}`;
  return { name, track1Id: track.track_id, track2Id: null, career: "" };
}

export function trackSources(
  track: Track,
  competencies: readonly Competency[],
  courses: readonly Course[],
): { source: string; asOf: string }[] {
  const rows = [
    track,
    ...competencies.filter((competency) => competency.track_id === track.track_id),
    ...courses.filter((course) => course.track_id === track.track_id),
  ];
  const seen = new Set<string>();
  return rows.flatMap(({ source, as_of }) => {
    const key = `${source}\u0000${as_of}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ source, asOf: as_of }];
  });
}
