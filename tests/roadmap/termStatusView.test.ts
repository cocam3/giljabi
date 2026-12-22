import { describe, expect, it } from "vitest";
import {
  createRoadmap,
  currentTermKey,
  TERM_ORDER,
  termChecklist,
  termChoices,
  termProgressText,
  type Profile,
  type Roadmap,
} from "@/lib/roadmap";

const profile: Profile = {
  admissionYear: 2000,
  dayNight: "주간",
  currentYear: 2,
  currentSemester: 1,
};

const roadmap: Roadmap = {
  ...createRoadmap({
    name: "FAKE-roadmap",
    track1Id: "FAKE-track",
    track2Id: null,
    career: "FAKE-career",
  }, { id: "FAKE-id" }),
  items: [
    {
      id: "FAKE-external",
      kind: "external",
      term: "2-1",
      category: "기타",
      name: "FAKE-activity",
      completed: true,
    },
    {
      id: "FAKE-other",
      kind: "otherCourse",
      term: "2-1",
      name: "FAKE-other-course",
      credits: 0.5,
      completed: true,
    },
    {
      id: "FAKE-past",
      kind: "otherCourse",
      term: "1-2",
      name: "FAKE-past-course",
      credits: 1,
      completed: true,
    },
    {
      id: "FAKE-academic",
      kind: "academic",
      term: "2-1",
      name: "FAKE-academic",
      completed: false,
    },
    {
      id: "FAKE-course",
      kind: "course",
      term: "2-1",
      courseCode: "FAKE-code",
      courseName: "FAKE-name",
      trackId: "FAKE-track",
      credits: 1,
      completed: false,
    },
    {
      id: "FAKE-extra",
      kind: "extracurricular",
      term: "2-1",
      name: "FAKE-extra",
      completed: false,
    },
  ],
};

describe("학기 선택", () => {
  it("기본 정보의 이번 학기를 반환한다", () => {
    expect(currentTermKey(profile)).toBe("2-1");
  });

  it("계절학기를 끄면 정규 학기만 보인다", () => {
    expect(termChoices(roadmap, profile)).toEqual([
      "1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2",
    ]);
  });

  it("숨긴 계절학기 중 항목이 있는 칸은 순서대로 보인다", () => {
    const seasonal: Roadmap = {
      ...roadmap,
      items: [{ id: "FAKE-summer", term: "2-S", kind: "academic", name: "FAKE-summer", completed: false }],
    };
    expect(termChoices(seasonal, profile)).toEqual([
      "1-1", "1-2", "2-1", "2-S", "2-2", "3-1", "3-2", "4-1", "4-2",
    ]);
  });

  it("계절학기를 켜면 16칸 모두 보인다", () => {
    const choices = termChoices({ ...roadmap, showSeasonal: true }, profile);
    expect(choices).toHaveLength(16);
    expect(choices).toEqual(TERM_ORDER);
  });
});

describe("termChecklist", () => {
  it("해당 학기만 종류별로 묶고 교과 안에서 기존 순서를 유지한다", () => {
    const list = termChecklist(roadmap, "2-1", profile);
    expect(list.label).toBe("2학년 1학기");
    expect(list.groups.map(({ key, label, items }) => [key, label, items.map((item) => item.id)])).toEqual([
      ["course", "교과", ["FAKE-other", "FAKE-course"]],
      ["extracurricular", "비교과", ["FAKE-extra"]],
      ["academic", "학사제도", ["FAKE-academic"]],
      ["external", "교외활동", ["FAKE-external"]],
    ]);
    expect(list.total).toBe(5);
    expect(list.done).toBe(2);
    expect(list.credits).toEqual({ planned: 1.5, completed: 0.5 });
    expect(list.status).toBe("current");
  });

  it("지난 학기에 비어 있는 묶음을 제외한다", () => {
    const list = termChecklist(roadmap, "1-2", profile);
    expect(list.status).toBe("past");
    expect(list.groups.map((group) => group.key)).toEqual(["course"]);
  });

  it("빈 앞 학기의 개수와 학점은 모두 0이다", () => {
    expect(termChecklist(roadmap, "2-2", profile)).toMatchObject({
      term: "2-2",
      status: "future",
      groups: [],
      total: 0,
      done: 0,
      credits: { planned: 0, completed: 0 },
    });
  });
});

it("termProgressText는 계획 유무에 맞춰 완료 개수를 표시한다", () => {
  expect(termProgressText(0, 0)).toBe("이번 학기 계획 없음");
  expect(termProgressText(2, 5)).toBe("5개 중 2개 완료");
});
