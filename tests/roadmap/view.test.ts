import { describe, expect, it } from "vitest";
import { canToggleCompleted, saveStatusLabel, termLabel, validateNewRoadmapInput, visibleTerms, visibleTermsWithItems } from "../../lib/roadmap/view";
import type { Track } from "../../lib/data/schemas";
import type { Roadmap, RoadmapItem } from "../../lib/roadmap/schema";
import { TERM_ORDER } from "../../lib/roadmap/terms";

const tracks: Track[] = [
  { track_id: "FAKE-PL-T1", name: "가짜 트랙 하나", college: "가짜 단과대", day_night: "주간", status: "운영", source: "https://example.com", as_of: "2026-01-01" },
  { track_id: "FAKE-PL-T2", name: "가짜 트랙 둘", college: "가짜 단과대", day_night: "야간", status: "운영", source: "https://example.com", as_of: "2026-01-01" },
  { track_id: "FAKE-PL-STOP", name: "가짜 중지 트랙", college: "가짜 단과대", day_night: "주간", status: "모집중지", source: "https://example.com", as_of: "2026-01-01" },
];
const valid = { name: "내 로드맵", track1Id: "FAKE-PL-T1", track2Id: "FAKE-PL-T2", career: "가짜 희망 진로" };

describe("validateNewRoadmapInput", () => {
  it("accepts valid input", () => expect(validateNewRoadmapInput(valid, tracks)).toEqual({ ok: true }));
  it("rejects empty or too-long names", () => {
    expect(validateNewRoadmapInput({ ...valid, name: " " }, tracks)).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
    expect(validateNewRoadmapInput({ ...valid, name: "가".repeat(41) }, tracks)).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
  });
  it("requires an existing active first track", () => {
    expect(validateNewRoadmapInput({ ...valid, track1Id: "" }, tracks)).toMatchObject({ ok: false, errors: { track1Id: expect.any(String) } });
    expect(validateNewRoadmapInput({ ...valid, track1Id: "FAKE-PL-MISSING" }, tracks)).toMatchObject({ ok: false, errors: { track1Id: expect.any(String) } });
    expect(validateNewRoadmapInput({ ...valid, track1Id: "FAKE-PL-STOP" }, tracks)).toMatchObject({ ok: false, errors: { track1Id: expect.any(String) } });
  });
  it("rejects the same second track and allows no second track", () => {
    expect(validateNewRoadmapInput({ ...valid, track2Id: valid.track1Id }, tracks)).toMatchObject({ ok: false, errors: { track2Id: expect.any(String) } });
    expect(validateNewRoadmapInput({ ...valid, track2Id: null }, tracks)).toEqual({ ok: true });
  });
  it("limits career to 100 characters", () => {
    expect(validateNewRoadmapInput({ ...valid, career: "가".repeat(101) }, tracks)).toMatchObject({ ok: false, errors: { career: expect.any(String) } });
  });
});

const sampleRoadmap: Roadmap = {
  id: "FAKE-ROADMAP", name: "가짜 로드맵", track1Id: "FAKE-PL-T1", track2Id: null, career: "", showSeasonal: false,
  items: [{ id: "FAKE-ITEM", kind: "course", term: "1-S", completed: false, courseCode: "FAKE-C-1", courseName: "가짜 과목", credits: 3, trackId: "FAKE-PL-T1" }],
  fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "" })), isPublic: false,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("roadmap editor view helpers", () => {
  it("returns regular terms or TERM_ORDER", () => {
    expect(visibleTerms(false)).toEqual(["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"]);
    expect(visibleTerms(true)).toEqual(TERM_ORDER);
  });
  it("keeps seasonal terms visible when they contain items", () => {
    expect(visibleTermsWithItems(false, sampleRoadmap)).toContain("1-S");
  });
  it("labels regular and seasonal terms", () => {
    expect(termLabel("1-1")).toBe("1학년 1학기");
    expect(termLabel("2-S")).toBe("2학년 여름학기");
    expect(termLabel("4-W")).toBe("4학년 겨울학기");
  });
  it("allows completion according to term status", () => {
    const item = sampleRoadmap.items[0] as RoadmapItem;
    expect(canToggleCompleted(item, "past")).toBe(true);
    expect(canToggleCompleted(item, "current")).toBe(true);
    expect(canToggleCompleted(item, "future")).toBe(false);
    expect(canToggleCompleted({ ...item, completed: true }, "future")).toBe(true);
    expect(canToggleCompleted(item, null)).toBe(false);
  });
  it("labels the save status by state and place", () => {
    expect(saveStatusLabel("saved", "device")).toBe("이 기기에 저장됨");
    expect(saveStatusLabel("saved", "account")).toBe("계정에 저장됨");
    expect(saveStatusLabel("saving", "device")).toBe("저장 중…");
    expect(saveStatusLabel("saving", "account")).toBe("저장 중…");
    expect(saveStatusLabel("failed", "device")).toBe("저장하지 못했어요");
    expect(saveStatusLabel("failed", "account")).toBe("저장하지 못했어요");
  });
});
