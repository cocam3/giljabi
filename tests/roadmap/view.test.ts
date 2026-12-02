import { describe, expect, it } from "vitest";
import { validateNewRoadmapInput } from "../../lib/roadmap/view";
import type { Track } from "../../lib/data/schemas";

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
