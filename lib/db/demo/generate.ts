import type { z } from "zod";
import type { RuleData, Track } from "../../data/schemas";
import { profileSchema, roadmapSchema, type Profile, type Roadmap } from "../../roadmap/schema";
import { TERM_ORDER, type TermKey } from "../../roadmap/terms";
import { balanceSharedCourses } from "../../roadmap/balanceShared";
import { createRandom, pick, randomInt, shuffle } from "./random";
import { careers, externalActivities, extracurriculars, fiveYearExamples } from "./words";
import { validateDemoData } from "./validate";

export const regularTerms = TERM_ORDER.filter((term) => /^\d-[12]$/.test(term));
export const scenarioKeys = ["second-year-undecided", "third-year-partial", "fourth-year-almost"] as const;
export type ScenarioKey = typeof scenarioKeys[number];
export interface DemoScenario { profile: Profile; roadmap: Roadmap }
export interface DemoData {
  scenarios: Record<ScenarioKey, DemoScenario>;
  publicRoadmaps: { roadmap: Roadmap; copyCount: number }[];
}
export interface DemoOptions { seed: number; now: Date; publicPerCombo?: readonly [number, number] }

export function generateDemoData(rules: RuleData, { seed, now, publicPerCombo = [5, 10] }: DemoOptions): DemoData {
  const tracks = rules.tracks.filter((track) => track.status === "운영");
  if (!tracks.length || !rules.courses.length) throw new Error("학교 데이터가 없어요");
  const random = createRandom(seed);
  const [min, max] = publicPerCombo;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min) {
    throw new Error("트랙 조합별 개수 범위가 올바르지 않아요");
  }
  const timestamp = now.toISOString();
  let sequence = 0;
  // 전역 순번을 붙여 한 결과 안의 로드맵·항목 ID가 절대로 겹치지 않는다.
  const id = () => `demo-${seed}-${++sequence}`;

  function makeProfile(track: Track, currentYear: Profile["currentYear"], currentSemester: Profile["currentSemester"]): Profile {
    const input: z.input<typeof profileSchema> = {
      admissionYear: now.getUTCFullYear() - currentYear + 1,
      dayNight: track.day_night, currentYear, currentSemester,
    };
    return profileSchema.parse(input);
  }

  function makeRoadmap(first: Track, second: Track | null, profile: Profile, ratio: number, isPublic: boolean, label: string): Roadmap {
    const items: z.input<typeof roadmapSchema>["items"] = [];
    const currentTerm = `${profile.currentYear}-${profile.currentSemester}`;
    const currentIndex = regularTerms.indexOf(currentTerm as TermKey);
    const completed = (index: number) => index < currentIndex || (index === currentIndex && random() < 0.5);
    const rows = shuffle(random, rules.courses.filter((row) => row.track_id === first.track_id || row.track_id === second?.track_id));
    const unique = [...new Map(rows.map((row) => [row.course_code, row])).values()];
    const selected = unique.slice(0, Math.ceil(unique.length * ratio));
    const counts = new Map<TermKey, number>();
    for (const row of selected) {
      const recommended = (row.year - 1) * 2 + row.semester - 1;
      const offset = pick(random, [0, 0, 0, -1, 1]);
      const index = Math.max(0, Math.min(regularTerms.length - 1, recommended + offset));
      const term = regularTerms[index];
      // 현 RuleData에는 학기 학점 상한 열이 없다. 7개는 생성용 상한이며 학교 규정이 아니다.
      if ((counts.get(term) ?? 0) >= 7) continue;
      counts.set(term, (counts.get(term) ?? 0) + 1);
      items.push({
        id: id(),
        kind: "course",
        term,
        completed: completed(index),
        trackId: row.track_id,
        courseCode: row.course_code,
        courseName: row.course_name,
        credits: row.credits,
      });
    }
    // 비교과 목록(T-035) 로더가 아직 없으므로 승인된 예시 이름만 사용한다.
    const activityTerm = randomInt(random, 0, regularTerms.length - 1);
    items.push({ id: id(), kind: "extracurricular", term: regularTerms[activityTerm],
      completed: completed(activityTerm), name: pick(random, extracurriculars) });
    const externalTerm = randomInt(random, 0, regularTerms.length - 1);
    items.push({ id: id(), kind: "external", term: regularTerms[externalTerm],
      completed: completed(externalTerm), ...pick(random, externalActivities) });
    const input: z.input<typeof roadmapSchema> = {
      id: id(),
      name: `예시 데이터 · ${label}`,
      track1Id: first.track_id,
      track2Id: second?.track_id ?? null,
      career: pick(random, careers),
      showSeasonal: false,
      items,
      isPublic,
      fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: isPublic ? "" : pick(random, fiveYearExamples) })),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    // 공통 과목은 채우기와 같은 규칙(P-15)으로 두 트랙에 나눠 센다.
    return roadmapSchema.parse(balanceSharedCourses(roadmapSchema.parse(input), rules.courses));
  }

  const scenarios = {} as DemoData["scenarios"];
  // 비율은 권장 교육과정의 포함 정도를 조절하는 생성용 값이며 졸업요건 달성률이 아니다.
  const definitions = [
    { key: scenarioKeys[0], label: "2학년 1학기, 2트랙 미정", year: 2, semester: 1, ratio: 0.55, undecided: true },
    { key: scenarioKeys[1], label: "3학년 2학기, 일부 부족", year: 3, semester: 2, ratio: 0.65, undecided: false },
    { key: scenarioKeys[2], label: "4학년 1학기, 거의 충족", year: 4, semester: 1, ratio: 0.95, undecided: false },
  ] as const;
  for (const definition of definitions) {
    const [first, second] = shuffle(random, tracks);
    const profile = makeProfile(first, definition.year, definition.semester);
    scenarios[definition.key] = { profile, roadmap: makeRoadmap(first, definition.undecided ? null : second ?? null,
      profile, definition.ratio, false, definition.label) };
  }
  const publicRoadmaps: DemoData["publicRoadmaps"] = [];
  for (let left = 0; left < tracks.length; left++) {
    for (let right = tracks.length === 1 ? 0 : left + 1; right < tracks.length; right++) {
      const count = randomInt(random, min, max);
      for (let index = 0; index < count; index++) {
        let first = tracks[left];
        let second: Track | null = tracks.length === 1 ? null : tracks[right];
        if (second && random() < 0.5) [first, second] = [second, first];
        const profile = makeProfile(first, 4, 1);
        publicRoadmaps.push({ roadmap: makeRoadmap(first, second, profile, 0.7 + random() * 0.3, true, `공개 로드맵 ${publicRoadmaps.length + 1}`),
          copyCount: randomInt(random, 0, 50) });
      }
    }
  }
  const result = { scenarios, publicRoadmaps };
  validateDemoData(rules, result);
  return result;
}
