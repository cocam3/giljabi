import { describe, expect, it } from "vitest";
import { roadmapSchema, profileSchema } from "@/lib/roadmap/schema";
import { createRoadmap, setTermGoal } from "@/lib/roadmap/ops";

const itemBase = { id: "fake-id", term: "1-1", completed: false };
const valid = {
  id: "fake-roadmap", name: "가짜 로드맵", track1Id: "FAKE-T01", track2Id: null, career: "", showSeasonal: false,
  items: [
    { ...itemBase, kind: "course", courseCode: "FAKE101", courseName: "가짜과목1", credits: 0, trackId: "FAKE-T01" },
    { ...itemBase, id: "fake-other", kind: "otherCourse", name: "가짜 교과", credits: 1 },
    { ...itemBase, id: "fake-extra", kind: "extracurricular", name: "가짜 비교과" },
    { ...itemBase, id: "fake-academic", kind: "academic", name: "가짜 학사제도" },
    { ...itemBase, id: "fake-external", kind: "external", category: "기타", name: "가짜 활동" },
  ],
  fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })), isPublic: false,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("로드맵 스키마", () => {
  it("새 로드맵의 학기 목표 기본값은 빈 객체다", () => {
    expect(createRoadmap({ name: "가짜 새 로드맵", track1Id: "FAKE-T01", track2Id: null, career: "" }).termGoals).toEqual({});
  });
  it("항목 5종과 0학점을 허용한다", () => { expect(roadmapSchema.safeParse(valid).success).toBe(true); });
  it.each([
    { ...valid, items: [{ ...valid.items[0], term: "5-1" }] },
    { ...valid, items: [{ ...valid.items[0], credits: -1 }] },
    { ...valid, items: [{ ...itemBase, kind: "otherCourse", name: "", credits: 1 }] },
    { ...valid, items: [{ ...itemBase, kind: "course", courseName: "가짜과목", credits: 1, trackId: "FAKE-T01" }] },
    { ...valid, fiveYearPlan: [{ chips: ["취업", "취업"], text: "" }, ...valid.fiveYearPlan.slice(1)] },
    { ...valid, fiveYearPlan: valid.fiveYearPlan.slice(0, 4) },
    { ...valid, name: "가".repeat(41) },
  ])("잘못된 로드맵을 거부한다", (value) => { expect(roadmapSchema.safeParse(value).success).toBe(false); });
  it("기본 정보의 범위를 검사한다", () => {
    expect(profileSchema.safeParse({ admissionYear: 26, dayNight: "주간", currentYear: 1, currentSemester: 1 }).success).toBe(false);
    expect(profileSchema.safeParse({ admissionYear: 2025, dayNight: "주간", currentYear: 5, currentSemester: 1 }).success).toBe(false);
  });
  it("옛 v1 로드맵은 목표 기본값을 채우고 다른 필드를 보존한다", () => {
    const { termGoals: _termGoals, ...oldRoadmap } = createRoadmap(
      { name: "가짜 옛 로드맵", track1Id: "FAKE-T01", track2Id: null, career: "가짜 진로" },
      { id: "fake-old-v1", now: new Date("2026-01-01T00:00:00.000Z") },
    );
    void _termGoals;
    const parsed = roadmapSchema.parse(oldRoadmap);
    expect(parsed.termGoals).toEqual({});
    expect(parsed).toMatchObject(oldRoadmap);
  });
});

describe("setTermGoal", () => {
  const roadmap = createRoadmap({ name: "가짜 목표", track1Id: "FAKE-T01", track2Id: null, career: "" }, { id: "fake-goal" });
  it("60자와 UTF-16 길이가 더 긴 이모지 포함 60자를 허용한다", () => {
    expect(setTermGoal(roadmap, "1-1", "가".repeat(60)).ok).toBe(true);
    const emojiText = `${"😀".repeat(31)}${"가".repeat(29)}`;
    expect(emojiText.length).toBeGreaterThan(60);
    expect(setTermGoal(roadmap, "1-1", emojiText)).toMatchObject({ ok: true, roadmap: { termGoals: { "1-1": emojiText } } });
  });
  it("61자를 거절한다", () => {
    expect(setTermGoal(roadmap, "1-1", "가".repeat(61))).toEqual({ ok: false, reason: "tooLong" });
  });
  it("빈 값은 해당 학기 키만 지우고 양끝 공백은 정리한다", () => {
    const withTwoGoals = { ...roadmap, termGoals: { "1-1": "이전 목표", "1-2": "다른 목표" } };
    expect(setTermGoal(withTwoGoals, "1-1", "   ")).toMatchObject({ ok: true, roadmap: { termGoals: { "1-2": "다른 목표" } } });
    expect(setTermGoal(roadmap, "1-1", "  새 목표  ")).toMatchObject({ ok: true, roadmap: { termGoals: { "1-1": "새 목표" } } });
  });
  it("줄바꿈과 다른 제어 문자를 거절한다", () => {
    expect(setTermGoal(roadmap, "1-1", "한 줄\n아님")).toEqual({ ok: false, reason: "lineBreak" });
    expect(setTermGoal(roadmap, "1-1", "제어\u0007문자")).toEqual({ ok: false, reason: "control" });
  });
  it("목표가 같거나 이미 없는 키를 지울 때 같은 로드맵 객체를 돌려준다", () => {
    const withGoal = { ...roadmap, termGoals: { "1-1": "같은 목표" } };
    const unchangedGoal = setTermGoal(withGoal, "1-1", "같은 목표");
    expect(unchangedGoal.ok && unchangedGoal.roadmap).toBe(withGoal);
    const unchangedDelete = setTermGoal(roadmap, "1-1", "");
    expect(unchangedDelete.ok && unchangedDelete.roadmap).toBe(roadmap);
  });
});
