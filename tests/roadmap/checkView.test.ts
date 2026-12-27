import { describe, expect, it } from "vitest";

import type { Course, Requirement, RuleData, Track } from "../../lib/data/schemas";
import type { Roadmap } from "../../lib/roadmap/schema";
import {
  applicableRequirements,
  creditNotices,
  creditTableRows,
  fillCourseRows,
  judgementFor,
  judgementReasonView,
  microDegreeRows,
  progressView,
  requirementNoteText,
  toCheckJudgement,
  requirementCardView,
  requirementTitle,
  riskNotice,
  shortageText,
  type CreditRequirement,
} from "../../lib/roadmap/checkView";
import { judgeGraduation, summarizeCredits } from "../../lib/rules";

const source = "https://example.com/fake";

const track1: Track = {
  track_id: "FAKE-T1",
  name: "가짜 트랙 하나",
  college: "가짜 단과대",
  day_night: "주간",
  status: "운영",
  source,
  as_of: "2000-01-01",
};

const track2: Track = {
  ...track1,
  track_id: "FAKE-T2",
  name: "가짜 트랙 둘",
};

const tracks = [track1, track2];

function req(
  id: string,
  type: Requirement["type"],
  track = "ALL",
  from = 2000,
  until?: number,
): Requirement {
  const common = {
    rule_id: `FAKE-${id}`,
    applies_from: from,
    applies_until: until,
    applies_track: track,
    note: undefined,
    source,
    as_of: "2000-01-01",
  };

  return type === "비학점"
    ? { ...common, type, value: "가짜 조건" }
    : { ...common, type, value: 3 };
}

const base: Roadmap = {
  id: "FAKE-RM",
  name: "가짜 로드맵",
  track1Id: "FAKE-T1",
  track2Id: "FAKE-T2",
  career: "",
  showSeasonal: false,
  items: [{
    id: "FAKE-I",
    kind: "course",
    term: "1-1",
    completed: true,
    courseCode: "FAKE-C",
    courseName: "가짜 과목 이름",
    credits: 3,
    trackId: "FAKE-T1",
  }],
  fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })),
  isPublic: false,
  termGoals: {},
  createdAt: "2000-01-01T00:00:00.000Z",
  updatedAt: "2000-01-01T00:00:00.000Z",
};

describe("applicableRequirements", () => {
  it("입학년도 시작 경계는 포함하고 한 해 전은 제외한다", () => {
    const rows = [
      req("same-from", "전공", "ALL", 2000),
      req("later-from", "전공", "ALL", 2001),
    ];

    expect(applicableRequirements(rows, 2000, "FAKE-T1", null).map((row) => row.rule_id))
      .toEqual(["FAKE-same-from"]);
  });

  it("입학년도 종료 경계는 포함하고 한 해 뒤는 제외하며 종료가 없으면 끝없다", () => {
    const rows = [
      req("same-until", "전공", "ALL", 1900, 2000),
      req("past-until", "전공", "ALL", 1900, 1999),
      req("no-until", "전공", "ALL", 2000),
    ];

    expect(applicableRequirements(rows, 2000, "FAKE-T1", null).map((row) => row.rule_id))
      .toEqual(["FAKE-same-until", "FAKE-no-until"]);
  });

  it("ALL·1트랙·2트랙 행을 포함하고 다른 트랙은 제외한다", () => {
    const rows = [
      req("other", "전공", "FAKE-X"),
      req("t2", "전공", "FAKE-T2"),
      req("all", "전공"),
      req("t1", "전공", "FAKE-T1"),
    ];

    expect(applicableRequirements(rows, 2000, "FAKE-T1", "FAKE-T2").map((row) => row.rule_id))
      .toEqual(["FAKE-all", "FAKE-t1", "FAKE-t2"]);
  });

  it("2트랙이 없으면 1트랙과 ALL만 포함한다", () => {
    const rows = [req("t2", "전공", "FAKE-T2"), req("all", "전공"), req("t1", "전공", "FAKE-T1")];

    expect(applicableRequirements(rows, 2000, "FAKE-T1", null).map((row) => row.rule_id))
      .toEqual(["FAKE-all", "FAKE-t1"]);
  });

  it("종류·트랙·파일 순서대로 정렬하고 입력 배열은 바꾸지 않는다", () => {
    const rows = [
      req("later", "총학점"),
      req("t2-first", "전공", "FAKE-T2"),
      req("all-first", "전공"),
      req("t1", "전공", "FAKE-T1"),
      req("all-second", "전공"),
      req("extra", "비교과"),
      req("non-credit", "비학점"),
    ];
    const original = [...rows];

    expect(applicableRequirements(rows, 2000, "FAKE-T1", "FAKE-T2").map((row) => row.rule_id))
      .toEqual([
        "FAKE-later",
        "FAKE-all-first",
        "FAKE-all-second",
        "FAKE-t1",
        "FAKE-t2-first",
        "FAKE-extra",
        "FAKE-non-credit",
      ]);
    expect(rows).toEqual(original);
  });

  it("다른 입학년도 행만 있으면 빈 배열을 반환한다", () => {
    expect(applicableRequirements([req("wrong", "전공", "ALL", 2001)], 2000, "FAKE-T1", null))
      .toEqual([]);
  });
});

describe("requirementTitle", () => {
  it("ALL 행에는 트랙 이름을 붙이지 않는다", () => {
    expect(requirementTitle(req("all", "전공"), tracks)).toBe("전공");
  });

  it("트랙을 찾으면 이름을 붙인다", () => {
    expect(requirementTitle(req("named", "전공", "FAKE-T1"), tracks))
      .toBe("전공 · 가짜 트랙 하나");
  });

  it("트랙 이름이 없으면 track_id를 붙인다", () => {
    expect(requirementTitle(req("missing", "전공", "FAKE-UNKNOWN"), tracks))
      .toBe("전공 · FAKE-UNKNOWN");
  });

  it("비학점은 비학점 요건으로 표시한다", () => {
    expect(requirementTitle(req("non-credit", "비학점", "FAKE-T2"), tracks))
      .toBe("비학점 요건 · 가짜 트랙 둘");
  });
});

describe("requirementCardView", () => {
  const row = req("card", "전공") as CreditRequirement;

  it("판정이 없으면 판정 준비 중으로 표시한다", () => {
    expect(requirementCardView(row, tracks, { ready: false })).toMatchObject({
      requiredText: "필요 3학점",
      earnedText: null,
      statusText: "판정 준비 중",
    });
  });

  it("ready 판정에 ruleId가 없으면 판정 준비 중으로 표시한다", () => {
    expect(requirementCardView(row, tracks, {
      ready: true,
      notes: [],
      requirements: [],
      riskComputed: true,
      microDegrees: [],
    }).statusText).toBe("판정 준비 중");
  });

  it.each([
    ["met", "충족"],
    ["short", "부족"],
    ["risk", "졸업 위험"],
    [null, "아직 판정할 데이터가 없어요"],
  ] as const)("상태 %s를 글로 표시한다", (status, text) => {
    expect(requirementCardView(row, tracks, {
      ready: true,
      notes: [],
      requirements: [{
        ruleId: row.rule_id,
        earned: { completed: 1, withPlanned: 2 },
        status,
        fillCategories: [],
        shortBy: null,
        note: null,
      }],
      riskComputed: true,
      microDegrees: [],
    })).toMatchObject({
      earnedText: "완료 1학점 / 계획 포함 2학점",
      statusText: text,
    });
  });

  it("earned가 null이면 셀 데이터 없음 문구를 표시한다", () => {
    expect(requirementCardView(row, tracks, {
      ready: true,
      notes: [],
      requirements: [{ ruleId: row.rule_id, earned: null, status: null, fillCategories: [], shortBy: null, note: null }],
      riskComputed: false,
      microDegrees: [],
    }).earnedText).toBe("아직 셀 데이터가 없어요");
  });

  it("비교과 요건 단위는 포인트다", () => {
    const extracurricular = req("extra", "비교과") as CreditRequirement;

    expect(requirementCardView(extracurricular, tracks, { ready: false }))
      .toMatchObject({ requiredText: "필요 3포인트" });
  });
});

describe("riskNotice", () => {
  it("판정 준비 중에는 위험 안내를 표시하지 않는다", () => {
    expect(riskNotice({ ready: false })).toBeNull();
  });

  it("위험 계산을 마쳤으면 안내를 표시하지 않는다", () => {
    expect(riskNotice({ ready: true, notes: [], requirements: [], riskComputed: true, microDegrees: [] })).toBeNull();
  });

  it("위험 계산을 할 수 없으면 최대 학점 안내를 표시한다", () => {
    expect(riskNotice({ ready: true, notes: [], requirements: [], riskComputed: false, microDegrees: [] }))
      .toContain("학기당 최대 학점");
  });
});

describe("2부 다음 행동 보기", () => {
  const row = req("fill", "전공") as CreditRequirement;
  const judgement = (status: "met" | "short" | "risk", fillCategories = ["전필"] as const, shortBy: number | null = 2) => ({
    ruleId: row.rule_id,
    earned: { completed: 1, withPlanned: 1 },
    status,
    fillCategories: [...fillCategories],
    shortBy,
    note: null,
  });
  const course = (track_id: string, course_code: string, year: number, semester: number, category: Course["category"] = "전필"): Course => ({
    track_id, year, semester, category, course_code, course_name: `가짜 ${course_code}`, credits: 3, source, as_of: "2000-01-01",
  });

  it("judgementFor는 준비 전과 없는 ruleId에 null, 있으면 판정을 준다", () => {
    const found = judgement("short");
    expect(judgementFor({ ready: false }, row.rule_id)).toBeNull();
    expect(judgementFor({ ready: true, notes: [], requirements: [found], riskComputed: true, microDegrees: [] }, "FAKE-missing")).toBeNull();
    expect(judgementFor({ ready: true, notes: [], requirements: [found], riskComputed: true, microDegrees: [] }, row.rule_id)).toEqual(found);
  });

  it("부족·위험 문구는 받은 shortBy만 사용한다", () => {
    expect(shortageText(row, judgement("short"))).toBe("2학점 더 필요해요");
    expect(shortageText(req("points", "비교과") as CreditRequirement, { ...judgement("risk"), ruleId: "FAKE-points" })).toBe("2포인트 더 필요해요");
    expect(shortageText(row, judgement("met"))).toBeNull();
    expect(shortageText(row, judgement("short", ["전필"], 0))).toBeNull();
    expect(shortageText(row, judgement("risk", ["전필"], null))).toBeNull();
  });

  it("요건에 맞고 로드맵에 없는 과목을 학기 순으로 중복 없이 고른다", () => {
    const courses = [
      course("FAKE-T1", "FAKE-LATE", 3, 1),
      course("FAKE-T1", "FAKE-EARLY", 1, 1),
      course("FAKE-T1", "FAKE-EXISTING", 2, 1),
      course("FAKE-T1", "FAKE-CATEGORY", 1, 2, "전선"),
      course("FAKE-T2", "FAKE-ALL", 1, 2),
      course("FAKE-T1", "FAKE-EARLY", 2, 1),
    ];
    const existingRoadmap = { ...base, items: [...base.items, { id: "FAKE-EX", kind: "course" as const, term: "2-1" as const, completed: false, courseCode: "FAKE-EXISTING", courseName: "가짜 기존", credits: 3, trackId: "FAKE-T1" }] };
    const found = judgement("short");
    expect(fillCourseRows(row, { ...found, status: "met" }, base, courses)).toEqual([]);
    expect(fillCourseRows(row, { ...found, fillCategories: [] }, base, courses)).toEqual([]);
    expect(fillCourseRows(row, found, existingRoadmap, courses).map((entry) => entry.courseCode)).toEqual(["FAKE-EARLY", "FAKE-ALL", "FAKE-LATE"]);
    expect(fillCourseRows({ ...row, applies_track: "FAKE-T2" }, found, base, courses).map((entry) => entry.trackId)).toEqual(["FAKE-T2"]);
  });

  it("마이크로디그리 행은 이름·출처를 찾고 데이터가 없으면 id와 null을 쓴다", () => {
    const data = { md_id: "FAKE-MD", name: "가짜 디그리", type: "가짜 유형", needs_application: true, course_name: "가짜 과목", credits: 3, source, as_of: "2000-01-01" };
    const progress = { mdId: "FAKE-MD", earned: { completed: 1, withPlanned: 2 }, required: null, needsApplication: true };
    expect(microDegreeRows({ ready: false }, [data])).toEqual([]);
    expect(microDegreeRows({ ready: true, notes: [], requirements: [], riskComputed: true, microDegrees: [progress] }, [data])).toEqual([{
      mdId: "FAKE-MD", name: "가짜 디그리", source, earnedText: "완료 1학점 / 계획 포함 2학점", requiredText: "필요 학점 데이터가 아직 없어요", needsApplication: true,
    }]);
    expect(microDegreeRows({ ready: true, notes: [], requirements: [], riskComputed: true, microDegrees: [{ ...progress, mdId: "FAKE-UNKNOWN" }] }, [])).toMatchObject([{ name: "FAKE-UNKNOWN", source: null }]);
  });
});

describe("creditTableRows", () => {
  it("교육과정 데이터가 없으면 null을 반환한다", () => {
    const empty = summarizeCredits({ ...base, items: [] }, []);

    expect(creditTableRows(empty.track1)).toBeNull();
  });

  it("교양·비교과가 데이터 없음으로 표시되며 0이 되지 않는다", () => {
    const empty = summarizeCredits({ ...base, items: [] }, []);
    const rows = creditTableRows({ ...empty.track1, hasData: true });

    expect(rows?.map(({ label }) => label))
      .toEqual(["전공기초(전기)", "전공필수(전필)", "전공선택(전선)", "교양", "비교과"]);
    expect(rows?.slice(3)).toEqual([
      { label: "교양", completed: null, withPlanned: null },
      { label: "비교과", completed: null, withPlanned: null },
    ]);
  });

  it("전기·전필·전선 값을 summarizeCredits 결과와 맞춘다", () => {
    const courses: Course[] = [
      {
        track_id: "FAKE-T1",
        year: 1,
        semester: 1,
        category: "전기",
        course_code: "FAKE-C",
        course_name: "가짜 과목 이름",
        credits: 3,
        source,
        as_of: "2000-01-01",
      },
      {
        track_id: "FAKE-T2",
        year: 1,
        semester: 1,
        category: "전필",
        course_code: "FAKE-C",
        course_name: "가짜 과목 이름",
        credits: 3,
        source,
        as_of: "2000-01-01",
      },
    ];
    const summary = summarizeCredits(base, courses);

    expect(creditTableRows(summary.track1)?.[0])
      .toEqual({ label: "전공기초(전기)", completed: 3, withPlanned: 3 });
    expect(creditTableRows(summary.track2!)?.[1])
      .toEqual({ label: "전공필수(전필)", completed: 0, withPlanned: 0 });
  });
});

describe("creditNotices", () => {
  const courses: Course[] = [
    {
      track_id: "FAKE-T1",
      year: 1,
      semester: 1,
      category: "전기",
      course_code: "FAKE-C",
      course_name: "가짜 과목 이름",
      credits: 3,
      source,
      as_of: "2000-01-01",
    },
    {
      track_id: "FAKE-T2",
      year: 1,
      semester: 1,
      category: "전필",
      course_code: "FAKE-C",
      course_name: "가짜 과목 이름",
      credits: 3,
      source,
      as_of: "2000-01-01",
    },
  ];

  it("공유 과목은 로드맵 과목 이름으로 표시한다", () => {
    const summary = summarizeCredits(base, courses);

    expect(creditNotices(summary, base).shared).toEqual(["가짜 과목 이름"]);
    expect(creditNotices(summary, base).sharedMessage).toBe("두 트랙에 모두 있는 과목 1개는 한 트랙에만 셌어요 (1트랙 1개 · 2트랙 0개). 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요.");
  });

  it("공유 과목의 학점을 센 트랙별 개수를 안내하고 중복 항목은 빼고 센다", () => {
    const first = base.items[0];
    if (first.kind !== "course") throw new Error("가짜 교과 항목 필요");
    const plan: Roadmap = { ...base, items: [
      first,
      { ...first, id: "FAKE-T2-I", courseCode: "FAKE-C2", courseName: "가짜 둘째 과목", countsFor: "track2" },
      { ...first, id: "FAKE-DUPLICATE", term: "2-1", countsFor: "track2" },
    ] };
    const summary = summarizeCredits(plan, [
      ...courses,
      ...courses.map((course) => ({ ...course, course_code: "FAKE-C2", course_name: "가짜 둘째 과목" })),
    ]);

    expect(creditNotices(summary, plan)).toMatchObject({
      shared: ["가짜 과목 이름", "가짜 둘째 과목"],
      sharedMessage: "두 트랙에 모두 있는 과목 2개는 한 트랙에만 셌어요 (1트랙 1개 · 2트랙 1개). 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요.",
    });
  });

  it("공유 과목이 모두 2트랙에 들어가면 1트랙 0개와 2트랙 개수를 안내한다", () => {
    const plan: Roadmap = { ...base, items: base.items.map((item) => item.kind === "course" ? { ...item, countsFor: "track2" } : item) };
    const summary = summarizeCredits(plan, courses);

    expect(creditNotices(summary, plan).sharedMessage).toBe("두 트랙에 모두 있는 과목 1개는 한 트랙에만 셌어요 (1트랙 0개 · 2트랙 1개). 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요.");
  });

  it("졸업 판정 코드를 바꾸지 않아도 선택한 트랙의 표와 전공 판정에 반영된다", () => {
    const trackRequirements = [req("t1-major", "전공", "FAKE-T1"), req("t2-major", "전공", "FAKE-T2")];
    const rules: RuleData = { tracks, courses, requirements: trackRequirements, micro_degrees: [], competencies: [] };
    const judge = (plan: Roadmap) => {
      const result = judgeGraduation({ roadmap: plan, rules, admissionYear: 2000 });
      const judgement = toCheckJudgement(result);
      return {
        result,
        cards: trackRequirements.map((row) => requirementCardView(row as CreditRequirement, tracks, judgement)),
      };
    };
    const before = judge(base);
    const after = judge({ ...base, items: base.items.map((item) => item.kind === "course" ? { ...item, countsFor: "track2" } : item) });

    expect(before.cards.map((card) => card.statusText)).toEqual(["충족", "부족"]);
    expect(after.cards.map((card) => card.statusText)).toEqual(["부족", "충족"]);
    expect(after.cards.map((card) => card.earnedText)).toEqual(["완료 0학점 / 계획 포함 0학점", "완료 3학점 / 계획 포함 3학점"]);
    expect(creditTableRows(after.result.credits.track1)?.[0]).toEqual({ label: "전공기초(전기)", completed: 0, withPlanned: 0 });
    expect(creditTableRows(after.result.credits.track2!)?.[1]).toEqual({ label: "전공필수(전필)", completed: 3, withPlanned: 3 });
    expect(after.result.credits.total).toEqual(before.result.credits.total);
    expect(after.result.progress).toEqual(before.result.progress);
  });

  it("로드맵에 없는 과목은 과목 코드로 표시한다", () => {
    const summary = summarizeCredits(base, courses);
    const unknown = { ...summary, needsCheck: [{ itemId: "FAKE-MISSING", courseCode: "FAKE-CODE" }] };

    expect(creditNotices(unknown, base).needsCheck).toEqual(["FAKE-CODE"]);
  });

  it("데이터 문제는 과목 이름(없으면 코드)을 앞에 붙인다", () => {
    const summary = summarizeCredits(base, courses);
    const issues = {
      ...summary,
      dataIssues: [
        { trackId: "FAKE-T1", courseCode: "FAKE-C", message: "가짜 문제" },
        { trackId: "FAKE-T1", courseCode: "FAKE-NOT-IN-ROADMAP", message: "가짜 문제 둘" },
      ],
    };

    expect(creditNotices(issues, base).dataIssues).toEqual(["가짜 과목 이름: 가짜 문제", "FAKE-NOT-IN-ROADMAP: 가짜 문제 둘"]);
  });

  it("문제가 없으면 알림 목록을 비운다", () => {
    const summary = summarizeCredits(base, courses);
    const noNotices = { ...summary, sharedCourses: [], needsCheck: [], dataIssues: [] };

    expect(creditNotices(noNotices, base)).toEqual({ shared: [], sharedMessage: null, needsCheck: [], dataIssues: [] });
  });
});

describe("judgementReasonView", () => {
  function course(trackId: string, code: string, category: Course["category"] = "전필", credits = 3): Course {
    return {
      track_id: trackId, course_code: code, course_name: `가짜 ${code} 과목`,
      year: 1, semester: 1, category, credits, source, as_of: "2000-01-01",
    };
  }

  const catalog = [course("FAKE-T1", "FAKE-C", "전기"), course("FAKE-T2", "FAKE-C", "전선", 2)];
  const total = req("reason-total", "총학점") as CreditRequirement;
  const major = { ...req("reason-major", "전공"), note: "가짜 비고: 전기 99 / 전필 98 / 전선 97" } as CreditRequirement;
  const first = base.items[0];
  if (first.kind !== "course") throw new Error("가짜 교과 항목 필요");

  function evaluate(row: CreditRequirement, roadmap: Roadmap = base, courses: Course[] = catalog) {
    const result = judgeGraduation({
      roadmap, admissionYear: 2000,
      rules: { tracks, courses, requirements: [row], micro_degrees: [], competencies: [] },
    });
    const found = judgementFor(toCheckJudgement(result), row.rule_id);
    return { result, found, reason: judgementReasonView(row, found, result.credits, roadmap, courses) };
  }

  it("빈 로드맵의 총학점·전공 비교와 요건 출처·기준일을 표시한다", () => {
    const empty = { ...base, items: [] };
    const totalReason = evaluate({ ...total, value: 130 }, empty).reason;
    const majorReason = evaluate({ ...major, value: 39 }, empty).reason;

    expect(totalReason).toMatchObject({
      hasData: true, comparisonText: "필요 130학점 · 계획 포함 0학점 → 130학점 부족",
      source, asOf: "2000-01-01", courses: [], categories: [], trackId: null,
    });
    expect(majorReason.comparisonText).toBe("필요 39학점 · 계획 포함 0학점 → 39학점 부족");
    expect(majorReason.categories).toEqual([
      { label: "전공기초(전기)", completed: 0, withPlanned: 0 },
      { label: "전공필수(전필)", completed: 0, withPlanned: 0 },
      { label: "전공선택(전선)", completed: 0, withPlanned: 0 },
    ]);
    expect(majorReason.note).toBe(`${major.note} · 판정 기준: 가짜 트랙 하나`);
  });

  it.each([false, true])("필요 학점과 정확히 같을 때 완료=%s에 맞는 충족 문구를 쓴다", (completed) => {
    const roadmap = { ...base, items: [{ ...first, completed }] };
    const { reason } = evaluate(total, roadmap);
    expect(reason.comparisonText).toBe(`필요 3학점 · 계획 포함 3학점 → ${completed ? "충족" : "계획대로면 충족"}`);
    expect(reason.comparisonText).not.toContain("0학점 부족");
    expect(reason.courses).toEqual([{
      itemId: first.id, name: "가짜 FAKE-C 과목", category: "전기", credits: 3,
      term: "1-1", completed, countedInText: "1트랙에 셈",
    }]);
  });

  it("필요 0학점도 충족으로 표시한다", () => {
    expect(evaluate({ ...total, value: 0 }, { ...base, items: [] }).reason.comparisonText)
      .toBe("필요 0학점 · 계획 포함 0학점 → 충족");
  });

  it.each(["교양", "비교과"] as const)("%s 판정이 null이면 계산 근거를 만들지 않는다", (type) => {
    const { reason } = evaluate({ ...total, type });
    expect(reason).toMatchObject({
      hasData: false, comparisonText: "판정할 데이터가 없어요", courses: [], categories: [],
      trackId: null, trackReason: null, source, asOf: "2000-01-01",
    });
  });

  it("판정 행이 없거나 한 트랙 교육과정이 없으면 데이터 없음으로 표시한다", () => {
    const summary = summarizeCredits(base, catalog);
    expect(judgementReasonView(major, null, summary, base, catalog).hasData).toBe(false);
    expect(evaluate(major, base, catalog.slice(0, 1)).reason).toMatchObject({
      comparisonText: "판정할 데이터가 없어요", courses: [], categories: [], trackId: null,
    });
  });

  it("2트랙에 배분한 공유 과목은 해당 전공과 총학점에서만 세며 각 계산의 학점을 보존한다", () => {
    const roadmap: Roadmap = { ...base, items: [{ ...first, countsFor: "track2", completed: false }] };
    const track2Reason = evaluate({ ...major, applies_track: "FAKE-T2", value: 2 }, roadmap).reason;
    const track1Reason = evaluate({ ...major, applies_track: "FAKE-T1" }, roadmap).reason;
    const totalReason = evaluate(total, roadmap).reason;

    expect(track2Reason).toMatchObject({
      trackId: "FAKE-T2", comparisonText: "필요 2학점 · 계획 포함 2학점 → 계획대로면 충족",
      courses: [{ itemId: first.id, category: "전선", credits: 2, countedInText: "2트랙에 셈", completed: false }],
    });
    expect(track2Reason.categories).toEqual(creditTableRows(summarizeCredits(roadmap, catalog).track2!)?.slice(0, 3));
    expect(track1Reason.courses).toEqual([]);
    expect(totalReason.courses).toMatchObject([{ credits: 3, countedInText: "2트랙에 셈" }]);
  });

  it("ALL 전공은 판정 결과의 기준 트랙을 따르고 비고의 숫자를 필요 학점으로 해석하지 않는다", () => {
    const { reason } = evaluate(major);
    expect(reason).toMatchObject({
      trackId: "FAKE-T2", trackReason: "두 트랙 중 더 모자란 쪽을 기준으로 판정했어요",
      comparisonText: "필요 3학점 · 계획 포함 0학점 → 3학점 부족", courses: [],
      note: `${major.note} · 판정 기준: 가짜 트랙 둘`,
    });
    expect(reason.categories.every((entry) => Object.keys(entry).sort().join(",") === "completed,label,withPlanned")).toBe(true);
  });

  it("계획 학점이 더 많아도 완료만으로 충족하지 못한 트랙이 기준이면 그 과목을 표시한다", () => {
    const courses = [course("FAKE-T1", "FAKE-A"), course("FAKE-T2", "FAKE-B", "전선", 6)];
    const roadmap: Roadmap = { ...base, items: [
      { ...first, id: "FAKE-A", courseCode: "FAKE-A", completed: true },
      { ...first, id: "FAKE-B", courseCode: "FAKE-B", trackId: "FAKE-T2", completed: false },
    ] };
    const { reason } = evaluate(major, roadmap, courses);
    expect(reason.trackId).toBe("FAKE-T2");
    expect(reason.comparisonText).toBe("필요 3학점 · 계획 포함 6학점 → 계획대로면 충족");
    expect(reason.courses.map((entry) => entry.itemId)).toEqual(["FAKE-B"]);
  });

  it("완료·계획 포함이 모두 같은 동률이면 엔진처럼 1트랙의 이수구분을 쓴다", () => {
    const courses = [course("FAKE-T1", "FAKE-A", "전기"), course("FAKE-T2", "FAKE-B", "전선")];
    const roadmap: Roadmap = { ...base, items: [
      { ...first, id: "FAKE-A", courseCode: "FAKE-A" },
      { ...first, id: "FAKE-B", courseCode: "FAKE-B", trackId: "FAKE-T2" },
    ] };
    const { reason } = evaluate(major, roadmap, courses);
    expect(reason.trackId).toBe("FAKE-T1");
    expect(reason.trackReason).toBe("두 트랙의 완료·계획 포함 학점이 같아 1트랙을 기준으로 판정했어요");
    expect(reason.note).toContain("판정 기준: 가짜 트랙 하나");
    expect(reason.courses.map((entry) => entry.category)).toEqual(["전기"]);
  });

  it("트랙이 하나면 두 트랙 비교라고 설명하지 않는다", () => {
    const { reason } = evaluate(major, { ...base, track2Id: null });
    expect(reason.trackId).toBe("FAKE-T1");
    expect(reason.trackReason).toBe("선택한 1트랙을 기준으로 판정했어요");
  });

  it("중복 교과는 제외하고 기타 과목과 확인 필요 교과는 총학점에서만 학기순으로 표시한다", () => {
    const roadmap: Roadmap = { ...base, items: [
      { ...first, id: "FAKE-DUP", term: "4-1" },
      { ...first, id: "FAKE-EARLY", term: "1-S", completed: false },
      { id: "FAKE-OTHER", kind: "otherCourse", name: "가짜 기타", credits: 1, completed: true, term: "2-1" },
      { ...first, id: "FAKE-UNKNOWN", courseCode: "FAKE-UNKNOWN", courseName: "가짜 확인 필요", credits: 2, term: "3-1" },
      { id: "FAKE-EXTRA", kind: "extracurricular", name: "가짜 활동", completed: false, term: "1-1" },
    ] };
    const { reason, result } = evaluate(total, roadmap);
    expect(reason.courses.map((entry) => entry.itemId)).toEqual(["FAKE-EARLY", "FAKE-OTHER", "FAKE-UNKNOWN"]);
    expect(reason.courses.map((entry) => entry.credits).reduce((a, b) => a + b, 0)).toBe(result.credits.total.withPlanned);
    expect(reason.courses.slice(1)).toMatchObject([
      { category: "기타 과목", name: "가짜 기타", credits: 1 },
      { category: "이수구분 확인 필요", name: "가짜 확인 필요", credits: 2 },
    ]);
    expect(evaluate({ ...major, applies_track: "FAKE-T1" }, roadmap).reason.courses.map((entry) => entry.itemId))
      .toEqual(["FAKE-EARLY"]);
  });

  it("소수 학점의 비교는 엔진의 반올림된 부족분을 그대로 쓴다", () => {
    const courses = [course("FAKE-T1", "FAKE-C", "전필", 0.1)];
    const { reason, found } = evaluate({ ...total, value: 0.3 }, base, courses);
    expect(found?.shortBy).toBe(0.2);
    expect(reason.comparisonText).toBe("필요 0.3학점 · 계획 포함 0.1학점 → 0.2학점 부족");
  });

  it("같은 입력에는 같은 표시를 만들고 판정·요약·로드맵·CSV 행을 바꾸지 않는다", () => {
    const { result, found } = evaluate(major);
    const input = [major, found, result.credits, base, catalog] as const;
    const before = structuredClone(input);
    const firstView = judgementReasonView(...input);
    expect(judgementReasonView(...input)).toEqual(firstView);
    expect(input).toEqual(before);
  });
});

describe("3부 졸업 판정 연결", () => {
  function requirement(id: string, type: CreditRequirement["type"], value: number): CreditRequirement {
    return {
      rule_id: `FAKE-${id}`, type, value, applies_track: "ALL", applies_from: 2000,
      applies_until: undefined, note: undefined, source, as_of: "2000-01-01",
    };
  }

  const met = requirement("MET", "총학점", 1);
  const short = requirement("SHORT", "총학점", 3);
  const planned = { ...requirement("PLANNED", "전공", 2), note: "FAKE-NOTE" };
  const unknown = requirement("UNKNOWN", "교양", 4);
  const rules: RuleData = {
    tracks: [{ ...track1, name: "FAKE-TRACK", college: "FAKE-COLLEGE" }],
    requirements: [planned, met, unknown, short],
    courses: ["FAKE-A", "FAKE-B", "FAKE-C"].map((code) => ({
      track_id: track1.track_id, course_code: code, course_name: `${code}-NAME`,
      year: 1, semester: 1, category: "전필", credits: 1, source, as_of: "2000-01-01",
    })),
    micro_degrees: [{
      md_id: "FAKE-MD", name: "FAKE-DEGREE", type: "FAKE-TYPE", needs_application: true,
      course_name: "FAKE-A-NAME", credits: 1, source, as_of: "2000-01-01",
    }],
    competencies: [],
  };
  const roadmap: Roadmap = {
    ...base, name: "FAKE-ROADMAP", track2Id: null,
    items: rules.courses.slice(0, 2).map((course, index) => ({
      id: `FAKE-I${index}`, kind: "course", term: "1-1", completed: index === 0,
      courseCode: course.course_code, courseName: course.course_name,
      credits: course.credits, trackId: course.track_id,
    })),
  };
  const input = { roadmap, rules, admissionYear: 2000 };

  it("toCheckJudgement는 판정 순서와 값만 옮기고 원본을 바꾸지 않는다", () => {
    const result = judgeGraduation(input);
    const original = structuredClone(result);
    expect(toCheckJudgement(result)).toEqual({
      ready: true,
      requirements: original.requirements.map((row) => ({
        ruleId: row.ruleId,
        earned: row.earned,
        status: row.status,
        fillCategories: row.fillCategories,
        shortBy: row.shortBy,
        note: row.basis.note,
      })),
      notes: original.notes,
      riskComputed: original.riskComputed,
      microDegrees: original.microDegrees,
    });
    expect(result).toEqual(original);
  });

  it("엔진의 네 상태를 카드에 표시하고 완료 체크가 바뀌면 다시 반영한다", () => {
    const judgement = toCheckJudgement(judgeGraduation(input));
    expect([met, planned, short, unknown].map((row) =>
      requirementCardView(row, rules.tracks, judgement).statusText,
    )).toEqual(["충족", "계획대로면 충족", "부족", "아직 판정할 데이터가 없어요"]);
    const updated = { ...roadmap, items: roadmap.items.map((item) => ({ ...item, completed: true })) };
    const next = toCheckJudgement(judgeGraduation({ ...input, roadmap: updated }));
    expect(requirementCardView(planned, rules.tracks, next).statusText).toBe("충족");
  });

  it("ALL 전공 비고는 판정 근거와 한 번만 나오고 근거가 없으면 CSV 비고를 쓴다", () => {
    const found = judgementFor(toCheckJudgement(judgeGraduation(input)), planned.rule_id);
    expect(requirementNoteText(planned, found)).toBe("FAKE-NOTE · 판정 기준: FAKE-TRACK");
    expect(requirementNoteText(planned, null)).toBe("FAKE-NOTE");
    if (!found) throw new Error("FAKE-PLANNED 판정 없음");
    expect(requirementNoteText(planned, { ...found, note: null })).toBe("FAKE-NOTE");
  });

  it("planned에는 부족 문구와 추가할 과목이 없다", () => {
    const found = judgementFor(toCheckJudgement(judgeGraduation(input)), planned.rule_id);
    if (!found) throw new Error("FAKE-PLANNED 판정 없음");
    expect(found.status).toBe("planned");
    expect(shortageText(planned, found)).toBeNull();
    expect(fillCourseRows(planned, found, roadmap, rules.courses)).toEqual([]);
  });

  it("progressView는 총학점 중 가장 큰 기준과 반올림한 비율을 표시한다", () => {
    expect(progressView(judgeGraduation(input), 2000)).toEqual({
      graduationCredits: "필요 3학점 · 완료 33% · 계획 포함 67%",
      roadmapItems: "항목 2개 중 1개 완료",
    });
  });

  it("필요 0학점은 100%로 표시하고 빈 로드맵을 안내한다", () => {
    const result = judgeGraduation({
      ...input,
      roadmap: { ...roadmap, items: [] },
      rules: { ...rules, requirements: [requirement("ZERO", "총학점", 0)] },
    });
    expect(progressView(result, 2000)).toEqual({
      graduationCredits: "필요 0학점 · 완료 100% · 계획 포함 100%",
      roadmapItems: "아직 넣은 항목이 없어요",
    });
  });

  it("입학년도가 없어도 마이크로디그리 진행을 표시한다", () => {
    const result = judgeGraduation({ ...input, admissionYear: null });
    expect(progressView(result, null).graduationCredits).toBe("입학년도를 넣으면 필요 학점을 보여 줘요");
    expect(microDegreeRows(toCheckJudgement(result), rules.micro_degrees))
      .toMatchObject([{ mdId: "FAKE-MD", earnedText: "완료 1학점 / 계획 포함 1학점" }]);
  });

  it("입학년도가 있고 총학점 행이 없으면 데이터 없음을 안내한다", () => {
    const result = judgeGraduation({ ...input, rules: { ...rules, requirements: [planned] } });
    expect(progressView(result, 2000).graduationCredits).toBe("내 입학년도의 졸업학점 데이터가 아직 없어요");
  });
});
