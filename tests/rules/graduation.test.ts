import { describe, expect, it } from "vitest";
import { loadRules } from "@/lib/data/loadRules";
import type { Course, MicroDegree, Requirement, RuleData } from "@/lib/data/schemas";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap/schema";
import { judgeGraduation, type CreditRequirementType, type JudgeGraduationInput } from "@/lib/rules";

const T1 = "FAKE-GRAD-T1";
const T2 = "FAKE-GRAD-T2";
const T3 = "FAKE-GRAD-T3";
const source = "https://example.com/fake";
const asOf = "2000-01-01";
const fixedDate = "2000-01-01T00:00:00.000Z";
type CreditRequirement = Exclude<Requirement, { type: "비학점" }>;
type CourseItem = Extract<Roadmap["items"][number], { kind: "course" }>;

function requirement(
  ruleId = "FAKE-R1",
  type: CreditRequirementType = "총학점",
  value = 1,
  appliesTrack = "ALL",
  overrides: Partial<CreditRequirement> = {},
): CreditRequirement {
  return {
    rule_id: ruleId, type, value, applies_track: appliesTrack,
    applies_from: 2000, applies_until: undefined, note: undefined,
    source, as_of: asOf, ...overrides,
  };
}

function course(code = "FAKE-C1", credits = 1, trackId = T1, category: Course["category"] = "전선"): Course {
  return {
    track_id: trackId, course_code: code, course_name: `${code}-NAME`,
    credits, category, year: 1, semester: 1, source, as_of: asOf,
  };
}

function courseItem(id = "FAKE-I1", overrides: Partial<CourseItem> = {}): CourseItem {
  return {
    id, kind: "course", courseCode: "FAKE-C1", courseName: "FAKE-C1-NAME",
    credits: 99, trackId: T1, term: "1-1", completed: true, ...overrides,
  };
}

function roadmap(items: Roadmap["items"] = [], track2Id: string | null = null): Roadmap {
  return roadmapSchema.parse({
    id: "FAKE-ROADMAP", name: "FAKE-ROADMAP-NAME", track1Id: T1, track2Id,
    career: "FAKE-CAREER", showSeasonal: false, items,
    fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })),
    isPublic: false, createdAt: fixedDate, updatedAt: fixedDate,
  });
}

function microDegree(mdId = "FAKE-MD1", courseName = "FAKE-C1-NAME", needsApplication = false): MicroDegree {
  return {
    md_id: mdId, name: `${mdId}-NAME`, type: "FAKE-MD-TYPE",
    needs_application: needsApplication, course_name: courseName,
    credits: 999, source, as_of: asOf,
  };
}

function rules(overrides: Partial<RuleData> = {}): RuleData {
  return {
    tracks: [T1, T2, T3].map((id) => ({
      track_id: id, name: `${id}-NAME`, college: "FAKE-COLLEGE",
      day_night: "주간", status: "운영", source, as_of: asOf,
    })),
    courses: [course()], requirements: [requirement()], micro_degrees: [], competencies: [],
    ...overrides,
  };
}

function judge(plan = roadmap(), data = rules(), admissionYear: number | null = 2000) {
  return judgeGraduation({ roadmap: plan, rules: data, admissionYear });
}

describe("judgeGraduation", () => {
  it("1. 완료 학점이 필요 학점과 딱 같으면 met", () => {
    const result = judge(roadmap([courseItem()]));
    expect(result.requirements).toEqual([{
      ruleId: "FAKE-R1", type: "총학점", required: 1,
      earned: { completed: 1, withPlanned: 1 }, status: "met", shortBy: 0,
      fillCategories: ["전기", "전필", "전선"],
      basis: { source, asOf, note: null },
    }]);
    expect(result.credits.total).toEqual({ completed: 1, withPlanned: 1 });
    expect(result.riskComputed).toBe(false);
    expect(result.progress.nonCurricularPoints).toBeNull();
    expect(result.notes).toEqual([]);
  });

  it("2. 완료와 계획 포함 모두 1 모자라면 short이고 부족분을 반올림한다", () => {
    const result = judge(roadmap([courseItem()]), rules({ requirements: [requirement("FAKE-R1", "총학점", 2)] }));
    expect(result.requirements[0]).toMatchObject({
      earned: { completed: 1, withPlanned: 1 }, status: "short", shortBy: 1,
    });
    const decimal = judge(roadmap([courseItem()]), rules({
      courses: [course("FAKE-C1", 0.1)], requirements: [requirement("FAKE-R1", "총학점", 0.3)],
    }));
    expect(decimal.requirements[0]).toMatchObject({ status: "short", shortBy: 0.2 });
    const rounded = judge(roadmap(), rules({ requirements: [requirement("FAKE-R1", "총학점", 0.126)] }));
    expect(rounded.requirements[0].shortBy).toBe(0.13);
  });

  it("3. 빈 로드맵은 양수 요건에 short, 0 요건에 met와 진행률 1이다", () => {
    const positive = judge();
    expect(positive.requirements[0]).toMatchObject({
      earned: { completed: 0, withPlanned: 0 }, status: "short", shortBy: 1,
    });
    expect(positive.progress.graduationCredits).toEqual({ completedRatio: 0, plannedRatio: 0 });
    const zero = judge(roadmap(), rules({ requirements: [requirement("FAKE-R0", "총학점", 0)] }));
    expect(zero.requirements[0]).toMatchObject({ status: "met", shortBy: 0 });
    expect(zero.progress.graduationCredits).toEqual({ completedRatio: 1, plannedRatio: 1 });
    expect(zero.progress.roadmapItems).toEqual({ done: 0, total: 0 });
  });

  it("4. 가짜 CSV의 0학점 과목만 있으면 사본 학점 대신 0으로 판정한다", async () => {
    const data = await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
    const fakeCourse = data.courses[0];
    const plan = roadmap([courseItem("FAKE-FIXTURE-I1", {
      courseCode: fakeCourse.course_code, courseName: fakeCourse.course_name, trackId: fakeCourse.track_id,
    })]);
    plan.track1Id = fakeCourse.track_id;
    const result = judge(plan, data);
    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0]).toMatchObject({
      ruleId: "FAKE-R02", earned: { completed: 0, withPlanned: 0 }, status: "short", shortBy: 1,
      basis: { source, asOf, note: "가짜 기준" },
    });
    expect(result.credits.total).toEqual({ completed: 0, withPlanned: 0 });
    expect(result.microDegrees[0]).toEqual({
      mdId: "FAKE-MD01", earned: { completed: 0, withPlanned: 0 }, required: null, needsApplication: false,
    });
  });

  it("5. 완료는 모자라지만 계획 포함이면 충족하여 planned와 shortBy 0이다", () => {
    const result = judge(roadmap([
      courseItem(), courseItem("FAKE-I2", { courseCode: "FAKE-C2", completed: false, term: "1-2" }),
    ]), rules({ courses: [course(), course("FAKE-C2")], requirements: [requirement("FAKE-R1", "총학점", 2)] }));
    expect(result.requirements[0]).toMatchObject({
      earned: { completed: 1, withPlanned: 2 }, status: "planned", shortBy: 0,
    });
    expect(result.progress.graduationCredits).toEqual({ completedRatio: 0.5, plannedRatio: 1 });
  });

  it("6. 적용 연도 경계를 포함하고 끝없는 요건과 종류·트랙·CSV 순서를 지킨다", () => {
    const bounded = rules({ requirements: [requirement("FAKE-BOUNDED", "총학점", 1, "ALL", {
      applies_from: 2000, applies_until: 2002,
    })] });
    for (const year of [2000, 2002]) expect(judge(roadmap(), bounded, year).requirements).toHaveLength(1);
    for (const year of [1999, 2003]) expect(judge(roadmap(), bounded, year).requirements).toEqual([]);
    const open = rules({ requirements: [requirement()] });
    expect(judge(roadmap(), open, 9999).requirements).toHaveLength(1);

    const unsorted = rules({ requirements: [
      requirement("FAKE-EXTRA", "비교과"),
      requirement("FAKE-MAJOR-T2", "전공", 1, T2),
      requirement("FAKE-TOTAL-T2", "총학점", 1, T2),
      requirement("FAKE-GENERAL", "교양"),
      requirement("FAKE-MAJOR-T1-A", "전공", 1, T1),
      requirement("FAKE-TOTAL-ALL-A"),
      requirement("FAKE-MAJOR-ALL", "전공"),
      requirement("FAKE-TOTAL-T1", "총학점", 1, T1),
      requirement("FAKE-MAJOR-T1-B", "전공", 1, T1),
      requirement("FAKE-TOTAL-ALL-B"),
    ] });
    expect(judge(roadmap([], T2), unsorted).requirements.map((row) => row.ruleId)).toEqual([
      "FAKE-TOTAL-ALL-A", "FAKE-TOTAL-ALL-B", "FAKE-TOTAL-T1", "FAKE-TOTAL-T2",
      "FAKE-MAJOR-ALL", "FAKE-MAJOR-T1-A", "FAKE-MAJOR-T1-B", "FAKE-MAJOR-T2",
      "FAKE-GENERAL", "FAKE-EXTRA",
    ]);
  });

  it("7. 선택하지 않은 트랙의 요건을 제외하고 맞는 행이 없을 때 안내한다", () => {
    const result = judge(roadmap([], T2), rules({ requirements: [
      requirement("FAKE-R-T3", "전공", 1, T3), requirement("FAKE-R-T1", "전공", 1, T1),
    ] }));
    expect(result.requirements.map((row) => row.ruleId)).toEqual(["FAKE-R-T1"]);
    const absent = judge(roadmap([], T2), rules({ requirements: [requirement("FAKE-R-T3", "전공", 1, T3)] }));
    expect(absent.requirements).toEqual([]);
    expect(absent.progress.graduationCredits).toBeNull();
    expect(absent.notes).toEqual(["이 입학년도와 트랙에 맞는 졸업요건 데이터가 아직 없어요"]);
  });

  it("8. 2트랙이 없으면 ALL 전공은 1트랙만 쓰고 기타 과목은 전공에서 제외한다", () => {
    const result = judge(roadmap([
      courseItem(),
      courseItem("FAKE-I2", { courseCode: "FAKE-C2", completed: false }),
      courseItem("FAKE-I3", { courseCode: "FAKE-C3", completed: false }),
      { id: "FAKE-OTHER", kind: "otherCourse", name: "FAKE-OTHER-NAME", credits: 7, term: "1-1", completed: true },
    ]), rules({
      courses: [course("FAKE-C1", 0.1, T1, "전기"), course("FAKE-C2", 0.2, T1, "전필"), course("FAKE-C3", 0.4, T1, "전선")],
      requirements: [requirement("FAKE-MAJOR", "전공", 0.7, "ALL", { note: "FAKE-NOTE" })],
    }));
    expect(result.credits.track2).toBeNull();
    expect(result.requirements[0]).toMatchObject({
      earned: { completed: 0.1, withPlanned: 0.7 }, status: "planned", shortBy: 0,
      fillCategories: ["전기", "전필", "전선"],
      basis: { source, asOf, note: `FAKE-NOTE · 판정 기준: ${T1}-NAME` },
    });
    expect(result.credits.total).toEqual({ completed: 7.1, withPlanned: 7.7 });
    const withoutName = rules({ tracks: [], requirements: [requirement("FAKE-MAJOR", "전공")] });
    expect(judge(roadmap([courseItem()]), withoutName).requirements[0].basis.note).toBe(`판정 기준: ${T1}`);
  });

  it("9. ALL 전공은 상태·계획 포함·완료·1트랙 순서로 더 부족한 트랙을 고른다", () => {
    const cases = [
      // 상태가 더 나쁘면 계획 포함 학점이 더 많아도 먼저 고른다.
      { first: [2, 2], second: [0, 8], required: 2, selected: T2, status: "planned" },
      { first: [0, 2], second: [0, 1], required: 2, selected: T2, status: "short" },
      { first: [0, 1], second: [0, 2], required: 2, selected: T1, status: "short" },
      // met보다 planned가 우선이고, 같은 상태에서는 계획 포함이 작은 쪽이다.
      { first: [0, 8], second: [2, 2], required: 2, selected: T1, status: "planned" },
      { first: [1, 8], second: [0, 7], required: 2, selected: T2, status: "planned" },
      // 계획 포함도 같으면 완료가 작은 쪽, 전부 같으면 1트랙이다.
      { first: [1, 8], second: [0, 8], required: 2, selected: T2, status: "planned" },
      { first: [0, 8], second: [1, 8], required: 2, selected: T1, status: "planned" },
      { first: [1, 8], second: [1, 8], required: 2, selected: T1, status: "planned" },
    ] as const;
    for (const entry of cases) {
      const items: Roadmap["items"] = [];
      const rows: Course[] = [];
      for (const [trackId, pair] of [[T1, entry.first], [T2, entry.second]] as const) {
        const [completed, withPlanned] = pair;
        const doneCode = `${trackId}-DONE`;
        const planCode = `${trackId}-PLAN`;
        rows.push(course(doneCode, completed, trackId), course(planCode, withPlanned - completed, trackId));
        items.push(courseItem(`${doneCode}-ITEM`, { courseCode: doneCode, trackId }),
          courseItem(`${planCode}-ITEM`, { courseCode: planCode, trackId, completed: false }));
      }
      const result = judge(roadmap(items, T2), rules({
        courses: rows, requirements: [requirement("FAKE-ALL-MAJOR", "전공", entry.required)],
      }));
      const expectedPair = entry.selected === T1 ? entry.first : entry.second;
      expect(result.requirements[0]).toMatchObject({
        earned: { completed: expectedPair[0], withPlanned: expectedPair[1] },
        status: entry.status, shortBy: Math.max(0, entry.required - expectedPair[1]),
        basis: { note: `판정 기준: ${entry.selected}-NAME` },
      });
    }
  });

  it("10. 두 학기의 같은 과목 코드는 한 번만 세고 공유 과목은 양 트랙 값을 유지한다", () => {
    const result = judge(roadmap([
      courseItem("FAKE-LATER", { term: "2-1" }), courseItem("FAKE-EARLIER"),
    ], T2), rules({
      courses: [course("FAKE-C1", 1, T1, "전기"), course("FAKE-C1", 0.5, T2, "전필")],
      requirements: [
        requirement("FAKE-TOTAL", "총학점", 2),
        requirement("FAKE-MAJOR-T1", "전공", 2, T1),
        requirement("FAKE-MAJOR-T2", "전공", 2, T2),
        requirement("FAKE-ALL-MAJOR", "전공", 2),
      ],
    }));
    expect(result.credits.total).toEqual({ completed: 1, withPlanned: 1 });
    expect(result.credits.items[0]).toMatchObject({ itemId: "FAKE-LATER", credits: 0, duplicateOf: "FAKE-EARLIER" });
    expect(result.requirements.map((row) => row.earned)).toEqual([
      { completed: 1, withPlanned: 1 }, { completed: 0.5, withPlanned: 0.5 },
      { completed: 1, withPlanned: 1 }, { completed: 0.5, withPlanned: 0.5 },
    ]);
    expect(result.requirements[0]).toMatchObject({ status: "short", shortBy: 1 });
    expect(result.notes).toEqual([]);
    expect(result.progress.roadmapItems).toEqual({ done: 2, total: 2 });
  });

  it("11. 한 트랙이라도 교육과정 데이터가 없으면 해당 전공과 ALL 전공을 판정하지 않는다", () => {
    for (const missingId of [T1, T2]) {
      const availableId = missingId === T1 ? T2 : T1;
      const result = judge(roadmap([courseItem("FAKE-I1", { trackId: availableId })], T2), rules({
        courses: [course("FAKE-C1", 1, availableId)],
        requirements: [
          requirement("FAKE-MISSING-MAJOR", "전공", 1, missingId),
          requirement("FAKE-ALL-MAJOR", "전공", 1, "ALL", { note: "FAKE-NOTE" }),
        ],
      }));
      expect(result.requirements).toHaveLength(2);
      for (const row of result.requirements) {
        expect(row).toMatchObject({ earned: null, status: null, shortBy: null, fillCategories: ["전기", "전필", "전선"] });
      }
      expect(result.requirements[0].basis.note).toBe(`FAKE-NOTE · ${missingId}-NAME 교육과정 데이터가 없어 판정하지 않았어요`);
    }
    const noNames = judge(roadmap([], T2), rules({
      tracks: [], courses: [], requirements: [requirement("FAKE-ALL-MAJOR", "전공")],
    }));
    expect(noNames.requirements[0].basis.note).toBe(`${T1} 교육과정 데이터가 없어 판정하지 않았어요`);
  });

  it("12. 교양과 비교과는 데이터가 없어 null과 빈 fillCategories를 돌려준다", () => {
    const result = judge(roadmap([courseItem()]), rules({ requirements: [
      requirement("FAKE-GENERAL", "교양", 0, "ALL", { note: "FAKE-GENERAL-NOTE" }),
      requirement("FAKE-EXTRA", "비교과", 1),
    ] }));
    expect(result.requirements).toHaveLength(2);
    for (const row of result.requirements) {
      expect(row).toMatchObject({ earned: null, status: null, shortBy: null, fillCategories: [] });
    }
    expect(result.requirements[0].basis).toEqual({ source, asOf, note: "FAKE-GENERAL-NOTE" });
    expect(result.requirements[1].basis.note).toBeNull();
  });

  it("13. 비학점 행은 결과에서 제외한다", () => {
    const nonCredit: Requirement = {
      rule_id: "FAKE-NON-CREDIT", type: "비학점", value: "FAKE-CHECK",
      applies_track: "ALL", applies_from: 2000, applies_until: undefined,
      note: undefined, source, as_of: asOf,
    };
    const result = judge(roadmap(), rules({ requirements: [nonCredit, requirement()] }));
    expect(result.requirements.map((row) => row.ruleId)).toEqual(["FAKE-R1"]);
    expect(judge(roadmap(), rules({ requirements: [nonCredit] })).requirements).toEqual([]);
  });

  it("14. 입학년도가 null이면 요건 대신 안내하고 마이크로디그리와 항목 수는 계산한다", () => {
    const result = judge(roadmap([courseItem()]), rules({ micro_degrees: [microDegree()] }), null);
    expect(result.requirements).toEqual([]);
    expect(result.progress.graduationCredits).toBeNull();
    expect(result.notes).toEqual(["입학년도가 없어 졸업요건을 고르지 못했어요. 기본 정보에서 입학년도를 넣어 주세요"]);
    expect(result.microDegrees).toEqual([{
      mdId: "FAKE-MD1", earned: { completed: 1, withPlanned: 1 }, required: null, needsApplication: false,
    }]);
    expect(result.progress.roadmapItems).toEqual({ done: 1, total: 1 });
  });

  it("15. 마이크로디그리는 공백만 정리하고 중복 학점과 첫 행의 신청 여부를 따른다", () => {
    const plan = roadmap([
      courseItem("FAKE-DUPLICATE", { term: "2-1", courseName: "FAKE-Alpha Beta" }),
      courseItem("FAKE-FIRST", { courseName: "  FAKE-Alpha\t  Beta \n" }),
      { id: "FAKE-OTHER", kind: "otherCourse", name: "FAKE-Gamma   Delta", credits: 0.2, term: "1-2", completed: false },
      { id: "FAKE-CASE", kind: "otherCourse", name: "FAKE-alpha Beta", credits: 10, term: "1-2", completed: true },
      { id: "FAKE-PAREN", kind: "otherCourse", name: "FAKE-Alpha (Beta)", credits: 10, term: "1-2", completed: true },
      { id: "FAKE-PUNCT", kind: "otherCourse", name: "FAKE-Alpha-Beta", credits: 10, term: "1-2", completed: false },
      { id: "FAKE-NO-SPACE", kind: "otherCourse", name: "FAKE-AlphaBeta", credits: 10, term: "1-2", completed: false },
      { id: "FAKE-EXTRA", kind: "extracurricular", name: "FAKE-Alpha Beta", term: "1-1", completed: true },
    ]);
    const result = judge(plan, rules({
      courses: [course("FAKE-C1", 0.1)],
      micro_degrees: [
        microDegree("FAKE-MD-B", " FAKE-Alpha   Beta ", true),
        microDegree("FAKE-MD-A", "FAKE-Gamma\tDelta", false),
        microDegree("FAKE-MD-B", "FAKE-Alpha Beta", false),
        microDegree("FAKE-MD-B", " FAKE-Gamma Delta ", true),
        microDegree("FAKE-MD-A", "FAKE-Alpha Beta", true),
        microDegree("FAKE-MD-EMPTY", "FAKE-UNMATCHED", false),
      ],
    }));
    expect(result.microDegrees).toEqual([
      { mdId: "FAKE-MD-B", earned: { completed: 0.1, withPlanned: 0.3 }, required: null, needsApplication: true },
      { mdId: "FAKE-MD-A", earned: { completed: 0.1, withPlanned: 0.3 }, required: null, needsApplication: false },
      { mdId: "FAKE-MD-EMPTY", earned: { completed: 0, withPlanned: 0 }, required: null, needsApplication: false },
    ]);
    expect(result.credits.items[0]).toMatchObject({ itemId: "FAKE-DUPLICATE", credits: 0, duplicateOf: "FAKE-FIRST" });
  });

  it("16. 총학점 요건이 없으면 진행률 null이고 여러 기준은 최댓값과 상한 1을 쓴다", () => {
    const plan = roadmap([courseItem(), courseItem("FAKE-I2", { courseCode: "FAKE-C2", completed: false })]);
    const courses = [course(), course("FAKE-C2", 2)];
    const absent = judge(plan, rules({ courses, requirements: [requirement("FAKE-MAJOR", "전공")] }));
    expect(absent.progress.graduationCredits).toBeNull();
    const multiple = judge(plan, rules({ courses, requirements: [
      requirement("FAKE-LOW", "총학점", 2), requirement("FAKE-HIGH", "총학점", 4), requirement("FAKE-MID", "총학점", 3),
    ] }));
    expect(multiple.progress.graduationCredits).toEqual({ completedRatio: 0.25, plannedRatio: 0.75 });
    expect(multiple.notes).toEqual(["총학점 기준이 여러 개라 가장 큰 값으로 계산했어요"]);
    const capped = judge(plan, rules({ courses, requirements: [requirement("FAKE-CAP", "총학점", 0.5)] }));
    expect(capped.progress.graduationCredits).toEqual({ completedRatio: 1, plannedRatio: 1 });
  });

  it("17. roadmapItems는 다섯 종류의 모든 항목을 완료 여부대로 센다", () => {
    const result = judge(roadmap([
      courseItem(),
      { id: "FAKE-OTHER", kind: "otherCourse", name: "FAKE-OTHER-NAME", credits: 0, term: "1-1", completed: false },
      { id: "FAKE-EXTRA", kind: "extracurricular", name: "FAKE-EXTRA-NAME", term: "1-2", completed: true },
      { id: "FAKE-ACADEMIC", kind: "academic", name: "FAKE-ACADEMIC-NAME", term: "1-2", completed: false },
      { id: "FAKE-EXTERNAL", kind: "external", category: "기타", name: "FAKE-EXTERNAL-NAME", term: "2-1", completed: true },
    ]));
    expect(result.progress.roadmapItems).toEqual({ done: 3, total: 5 });
    expect(result.credits.items).toHaveLength(2);
    expect(result.credits.total).toEqual({ completed: 1, withPlanned: 1 });
  });

  it("18. 같은 입력에 같은 결과를 내고 structuredClone과 비교한 입력을 바꾸지 않는다", () => {
    const input: JudgeGraduationInput = {
      roadmap: roadmap([
        courseItem("FAKE-LATER", { term: "2-1", completed: false }),
        courseItem("FAKE-EARLIER"),
      ], T2),
      admissionYear: 2000,
      rules: rules({
        courses: [course(), course("FAKE-C1", 0.5, T2)],
        requirements: [requirement("FAKE-MAJOR", "전공"), requirement("FAKE-TOTAL")],
        micro_degrees: [microDegree("FAKE-MD-B"), microDegree("FAKE-MD-A"), microDegree("FAKE-MD-B")],
      }),
    };
    const before = structuredClone(input);
    const first = judgeGraduation(input);
    expect(input).toEqual(before);
    expect(judgeGraduation(input)).toEqual(first);
    expect(input).toEqual(before);
  });
});
