import type { Competency, Course, RuleData, Track } from "@/lib/data";

export interface RefMap {
  tracks: Map<string, Track>;
  competencies: Map<string, Competency>;
  courses: Map<string, Course>;
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function buildCandidates(data: Pick<RuleData, "tracks" | "competencies" | "courses">) {
  const tracks = data.tracks.filter((row) => row.status === "운영")
    .sort((a, b) => compare(a.track_id, b.track_id));
  const ids = new Set(tracks.map((row) => row.track_id));
  const competencies = data.competencies.filter((row) => ids.has(row.track_id))
    .sort((a, b) => compare(a.track_id, b.track_id) || compare(JSON.stringify(a), JSON.stringify(b)));
  const courses = data.courses.filter((row) => ids.has(row.track_id))
    .sort((a, b) => compare(a.track_id, b.track_id) || compare(a.course_code, b.course_code)
      || compare(JSON.stringify(a), JSON.stringify(b)));
  const refMap: RefMap = {
    tracks: new Map(tracks.map((row, i) => [`T${i + 1}`, row])),
    competencies: new Map(competencies.map((row, i) => [`C${i + 1}`, row])),
    courses: new Map(courses.map((row, i) => [`K${i + 1}`, row])),
  };
  const trackRefs = new Map([...refMap.tracks].map(([ref, row]) => [row.track_id, ref]));
  const candidates = {
    tracks: [...refMap.tracks].map(([ref, row]) => ({ ref, name: row.name })),
    competencies: [...refMap.competencies].map(([ref, row]) => ({
      ref, track_ref: trackRefs.get(row.track_id)!, competency: row.competency, career: row.career,
    })),
    courses: [...refMap.courses].map(([ref, row]) => ({
      ref, track_ref: trackRefs.get(row.track_id)!, course_name: row.course_name, category: row.category, year: row.year,
    })),
  };
  return { candidates, refMap };
}
export type Candidates = ReturnType<typeof buildCandidates>["candidates"];
