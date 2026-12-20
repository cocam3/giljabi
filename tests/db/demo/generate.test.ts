import { describe, expect, test } from "vitest";
import { loadRules } from "@/lib/data/loadRules";
import type { RuleData } from "@/lib/data/schemas";
import { generateDemoData, regularTerms, scenarioKeys, type DemoData } from "@/lib/db/demo/generate";
import { validateDemoData } from "@/lib/db/demo/validate";
import { createRandom, shuffle } from "@/lib/db/demo/random";
import { roadmapSchema, profileSchema, type RoadmapItem } from "@/lib/roadmap/schema";

const fixtures = await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
const options = { seed: 20261215, now: new Date("2026-12-15T00:00:00.000Z") };
const allRoadmaps = (data: DemoData) => [...Object.values(data.scenarios).map(({ roadmap }) => roadmap), ...data.publicRoadmaps.map(({ roadmap }) => roadmap)];

function expandedRules(): RuleData {
  const rules = structuredClone(fixtures);
  rules.tracks[2].status = "운영";
  rules.courses = rules.tracks.flatMap((track) => regularTerms.flatMap((_, index) => Array.from({ length: 4 }, (_, count) => ({
    ...fixtures.courses[0], track_id: track.track_id, year: Math.floor(index / 2) + 1, semester: index % 2 + 1,
    course_code: `FAKE-${track.track_id}-${index}-${count}`, course_name: `FAKE-예시과목-${index}-${count}`, credits: count + 1,
    source: "https://example.com/fake",
  }))));
  return rules;
}

describe("예시 데이터 생성", () => {
  test("같은 시드·시각은 같은 JSON이며 다른 시드는 다르다. 입력은 바꾸지 않는다", () => {
    const before = structuredClone(fixtures);
    const first = generateDemoData(fixtures, options);
    expect(JSON.stringify(first)).toBe(JSON.stringify(generateDemoData(fixtures, options)));
    expect(JSON.stringify(first)).not.toBe(JSON.stringify(generateDemoData(fixtures, { ...options, seed: 1 })));
    expect(fixtures).toEqual(before);
  });

  test.each([1, 2])("운영 트랙 %s개에서도 시나리오 이름은 한국어이며 40자 이내다", (trackCount) => {
    const rules = structuredClone(fixtures);
    rules.tracks = rules.tracks.filter((track) => track.status === "운영").slice(0, trackCount);
    expect(rules.tracks).toHaveLength(trackCount);
    const data = generateDemoData(rules, options);
    expect(Object.keys(data.scenarios)).toEqual(scenarioKeys);
    expect(Object.values(data.scenarios).map(({ roadmap }) => roadmap.name)).toEqual([
      "예시 데이터 · 2학년 1학기, 2트랙 미정",
      "예시 데이터 · 3학년 2학기, 일부 부족",
      "예시 데이터 · 4학년 1학기, 거의 충족",
    ]);
    for (const roadmap of allRoadmaps(data)) {
      expect(roadmap.name.length).toBeLessThanOrEqual(40);
      for (const key of scenarioKeys) expect(roadmap.name).not.toContain(key);
    }
  });

  test("fixtures 사본·스키마·공개 설정·고유 ID·금지 키·모집중지 트랙 제외", () => {
    const data = generateDemoData(fixtures, options);
    expect(Object.keys(data.scenarios)).toEqual(scenarioKeys);
    const ids: string[] = [];
    const walk = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          expect(["email", "studentId", "phone", "affiliation", "fullName"]).not.toContain(key);
          if (key === "name") expect(typeof child === "string" && child.startsWith("예시")).toBe(true);
          walk(child);
        }
      }
    };
    walk(data);
    for (const { profile } of Object.values(data.scenarios)) expect(profileSchema.safeParse(profile).success).toBe(true);
    for (const roadmap of allRoadmaps(data)) {
      expect(roadmapSchema.safeParse(roadmap).success).toBe(true);
      expect([roadmap.track1Id, roadmap.track2Id]).not.toContain("FAKE-T03");
      ids.push(roadmap.id, ...roadmap.items.map((item) => item.id));
      const courses = roadmap.items.filter((item) => item.kind === "course");
      expect(new Set(courses.map((item) => item.courseCode)).size).toBe(courses.length);
      for (const item of courses) expect(fixtures.courses).toEqual(expect.arrayContaining([expect.objectContaining({
        track_id: item.trackId, course_code: item.courseCode, course_name: item.courseName, credits: item.credits,
      })]));
    }
    expect(new Set(ids).size).toBe(ids.length);
    for (const scenario of Object.values(data.scenarios)) expect(scenario.roadmap.isPublic).toBe(false);
    for (const { roadmap, copyCount } of data.publicRoadmaps) {
      expect(roadmap.isPublic).toBe(true);
      expect(copyCount).toBeGreaterThanOrEqual(0);
      expect(copyCount).toBeLessThanOrEqual(50);
      expect(roadmap.fiveYearPlan.every((entry) => entry.text === "" && entry.chips.length === 0)).toBe(true);
      expect(roadmap.items.every((item) => !("memo" in item))).toBe(true);
    }
  });

  test("운영 트랙의 순서 없는 모든 두 트랙 조합에 기본 5~10개, 사용자 범위도 준수", () => {
    const rules = expandedRules();
    for (const range of [undefined, [2, 3] as const]) {
      const data = generateDemoData(rules, { ...options, publicPerCombo: range });
      const counts = new Map<string, number>();
      for (const { roadmap } of data.publicRoadmaps) {
        expect(roadmap.track1Id).not.toBe(roadmap.track2Id);
        const key = [roadmap.track1Id, roadmap.track2Id].sort().join("+");
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      expect(counts.size).toBe(3);
      for (const count of counts.values()) {
        expect(count).toBeGreaterThanOrEqual(range?.[0] ?? 5);
        expect(count).toBeLessThanOrEqual(range?.[1] ?? 10);
      }
    }
  });

  test("운영 트랙 하나는 2트랙 null, 운영 트랙·과목이 없으면 오류", () => {
    const rules = structuredClone(fixtures);
    rules.tracks = rules.tracks.slice(0, 1);
    const data = generateDemoData(rules, options);
    expect(data.publicRoadmaps.length).toBeGreaterThanOrEqual(5);
    for (const roadmap of allRoadmaps(data)) expect(roadmap.track2Id).toBeNull();
    expect(() => generateDemoData({ ...rules, tracks: [] }, options)).toThrow("학교 데이터가 없어요");
    expect(() => generateDemoData({ ...rules, courses: [] }, options)).toThrow("학교 데이터가 없어요");
    expect(() => generateDemoData({ ...rules, tracks: rules.tracks.map((track) => ({ ...track, status: "모집중지" })) }, options)).toThrow("학교 데이터가 없어요");
  });

  test("같은 코드가 여러 학기·두 트랙에 있어도 중복은 0이고 실제 선택 행의 사본이다", () => {
    const rules = structuredClone(fixtures);
    rules.courses.push({ ...rules.courses[0], semester: 2, credits: 4, course_name: "FAKE-다른학기" });
    rules.courses.push({ ...rules.courses[0], track_id: "FAKE-T02", course_name: "FAKE-다른트랙", credits: 5 });
    for (let seed = 0; seed < 10; seed++) {
      const data = generateDemoData(rules, { ...options, seed });
      expect(() => validateDemoData(rules, data)).not.toThrow();
      for (const roadmap of allRoadmaps(data)) {
        const courses = roadmap.items.filter((item) => item.kind === "course");
        expect(new Set(courses.map((item) => item.courseCode)).size).toBe(courses.length);
      }
    }
  });

  test("정규 학기 ±1 이동·7개 상한·이수 상태와 생성용 포함 비율", () => {
    const rules = expandedRules();
    const data = generateDemoData(rules, options);
    for (const roadmap of allRoadmaps(data)) {
      for (const item of roadmap.items) {
        expect(regularTerms).toContain(item.term);
        if (item.kind !== "course") continue;
        const row = rules.courses.find((row) => row.course_code === item.courseCode)!;
        expect(Math.abs(regularTerms.indexOf(item.term) - ((row.year - 1) * 2 + row.semester - 1))).toBeLessThanOrEqual(1);
      }
      for (const term of regularTerms) expect(roadmap.items.filter((item) => item.kind === "course" && item.term === term).length).toBeLessThanOrEqual(7);
    }
    for (const { profile, roadmap } of Object.values(data.scenarios)) {
      const current = regularTerms.indexOf(`${profile.currentYear}-${profile.currentSemester}`);
      for (const item of roadmap.items.filter((item) => item.kind === "course")) {
        const index = regularTerms.indexOf(item.term);
        if (index < current) expect(item.completed).toBe(true);
        if (index > current) expect(item.completed).toBe(false);
      }
    }
    const undecided = data.scenarios["second-year-undecided"];
    expect(undecided.profile).toMatchObject({ currentYear: 2, currentSemester: 1 });
    expect(undecided.roadmap.track2Id).toBeNull();
    const count = (key: "third-year-partial" | "fourth-year-almost") => data.scenarios[key].roadmap.items.filter((item) => item.kind === "course").length;
    expect(count("fourth-year-almost")).toBeGreaterThan(count("third-year-partial"));
    expect(data.scenarios["third-year-partial"].profile).toMatchObject({ currentYear: 3, currentSemester: 2 });
    expect(data.scenarios["fourth-year-almost"].profile).toMatchObject({ currentYear: 4, currentSemester: 1 });
  });

  test.each([[0, 1], [2, 1], [1.5, 2]] as const)("잘못된 생성 개수 범위 %s,%s", (min, max) => {
    expect(() => generateDemoData(fixtures, { ...options, publicPerCombo: [min, max] })).toThrow();
  });

  test("섞기는 원본을 보존하며 같은 시드로 재현된다", () => {
    const input = [1, 2, 3, 4];
    expect(shuffle(createRandom(1), input)).toEqual(shuffle(createRandom(1), input));
    expect(input).toEqual([1, 2, 3, 4]);
    expect(() => createRandom(1.5)).toThrow();
  });
});

describe("예시 데이터 검증 방어", () => {
  function withCourse() {
    const data = generateDemoData(fixtures, options);
    const roadmap = data.publicRoadmaps[0].roadmap;
    const item = roadmap.items.find((item): item is Extract<RoadmapItem, { kind: "course" }> => item.kind === "course")!;
    return { data, roadmap, item };
  }
  test.each(["credits", "courseName", "courseCode"] as const)("CSV와 다른 %s 거부", (field) => {
    const { data, item } = withCourse();
    if (field === "credits") item.credits += 1;
    else item[field] = "FAKE-없는값";
    expect(() => validateDemoData(fixtures, data)).toThrow("CSV와 다른");
  });
  test("다른 ID의 중복 과목도 거부", () => {
    const { data, roadmap, item } = withCourse();
    roadmap.items.push({ ...item, id: "FAKE-duplicate" });
    expect(() => validateDemoData(fixtures, data)).toThrow("중복 과목");
  });
  test.each(["email", "studentId", "phone", "affiliation", "name"])("중첩된 금지 키 %s 거부", (key) => {
    const { data } = withCourse();
    Object.assign(data.scenarios["second-year-undecided"].profile, { nested: [{ [key]: "FAKE-개인정보" }] });
    expect(() => validateDemoData(fixtures, data)).toThrow("금지된 개인정보 키");
  });
  test("공개 5년 계획 글·메모 거부", () => {
    const { data, roadmap, item } = withCourse();
    roadmap.fiveYearPlan[0].text = "FAKE-비공개";
    expect(() => validateDemoData(fixtures, data)).toThrow("5년 계획 글·메모");
    roadmap.fiveYearPlan[0].text = "";
    item.memo = "FAKE-비공개";
    expect(() => validateDemoData(fixtures, data)).toThrow("5년 계획 글·메모");
  });
  test("교과의 이름·중첩 roadmap 이름을 개인정보 키 허용 위치로 오인하지 않는다", () => {
    const { data, item } = withCourse();
    Object.assign(item, { name: "FAKE-사람이름" });
    expect(() => validateDemoData(fixtures, data)).toThrow("금지된 개인정보 키");
    const clean = withCourse().data;
    Object.assign(clean.scenarios["second-year-undecided"].profile, { nested: { roadmap: { name: "FAKE-사람이름" } } });
    expect(() => validateDemoData(fixtures, clean)).toThrow("금지된 개인정보 키");
  });
});
