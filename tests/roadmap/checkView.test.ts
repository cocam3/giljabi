import { describe, expect, it } from "vitest";

import type { Course, Requirement, Track } from "../../lib/data/schemas";
import type { Roadmap } from "../../lib/roadmap/schema";
import {
  applicableRequirements,
  creditNotices,
  creditTableRows,
  requirementCardView,
  requirementTitle,
  riskNotice,
  type CreditRequirement,
} from "../../lib/roadmap/checkView";
import { summarizeCredits } from "../../lib/rules";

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
      requirements: [],
      riskComputed: true,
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
      requirements: [{
        ruleId: row.rule_id,
        earned: { completed: 1, withPlanned: 2 },
        status,
      }],
      riskComputed: true,
    })).toMatchObject({
      earnedText: "완료 1학점 / 계획 포함 2학점",
      statusText: text,
    });
  });

  it("earned가 null이면 셀 데이터 없음 문구를 표시한다", () => {
    expect(requirementCardView(row, tracks, {
      ready: true,
      requirements: [{ ruleId: row.rule_id, earned: null, status: null }],
      riskComputed: false,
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
    expect(riskNotice({ ready: true, requirements: [], riskComputed: true })).toBeNull();
  });

  it("위험 계산을 할 수 없으면 최대 학점 안내를 표시한다", () => {
    expect(riskNotice({ ready: true, requirements: [], riskComputed: false }))
      .toContain("학기당 최대 학점");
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
      .toEqual({ label: "전공필수(전필)", completed: 3, withPlanned: 3 });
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

    expect(creditNotices(noNotices, base)).toEqual({ shared: [], needsCheck: [], dataIssues: [] });
  });
});
