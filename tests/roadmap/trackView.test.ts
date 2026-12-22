import { describe, expect, it } from "vitest";
import type { Competency, Course, Track } from "@/lib/data/schemas";
import { roadmapInputFromRecommendation } from "@/lib/ai/find/view";
import type { FindResponse } from "@/lib/ai/find/schemas";
import { curriculumTerms, newRoadmapInputForTrack, trackCompetencies, trackSources } from "@/lib/roadmap/trackView";

const track = (overrides: Partial<Track> = {}): Track => ({
  track_id: "FAKE-TRACK-1",
  name: "FAKE-트랙",
  college: "FAKE-단과대학",
  day_night: "주간",
  status: "운영",
  source: "https://example.com/fake",
  as_of: "2026-01-01",
  ...overrides,
});

const course = (overrides: Partial<Course> = {}): Course => ({
  track_id: "FAKE-TRACK-1",
  year: 1,
  semester: 1,
  category: "전선",
  course_code: "FAKE-COURSE-1",
  course_name: "FAKE-과목",
  credits: 0,
  source: "https://example.com/fake",
  as_of: "2026-01-01",
  ...overrides,
});

const competency = (overrides: Partial<Competency> = {}): Competency => ({
  track_id: "FAKE-TRACK-1",
  competency: "FAKE-역량",
  career: "FAKE-진로",
  certificate: undefined,
  source: "https://example.com/fake",
  as_of: "2026-01-01",
  ...overrides,
});

describe("trackView", () => {
  it("1학년 1학기부터 4학년 2학기까지 8칸을 순서대로 내고 빈 칸은 빈 배열이다", () => {
    const terms = curriculumTerms([course(), course({ year: 4, semester: 2, course_code: "FAKE-LAST" })], "FAKE-TRACK-1");
    expect(terms.map((term) => term.label)).toEqual([
      "1학년 1학기", "1학년 2학기", "2학년 1학기", "2학년 2학기",
      "3학년 1학기", "3학년 2학기", "4학년 1학기", "4학년 2학기",
    ]);
    expect(terms[1].courses).toEqual([]);
    expect(terms[7].courses[0].course_code).toBe("FAKE-LAST");
  });

  it("다른 트랙 행을 빼고 칸 안은 전기·전필·전선 순, 같으면 원래 순서다", () => {
    const courses = [
      course({ course_code: "FAKE-ELECTIVE-A" }),
      course({ category: "전필", course_code: "FAKE-REQUIRED" }),
      course({ category: "전기", course_code: "FAKE-BASIC" }),
      course({ course_code: "FAKE-ELECTIVE-B" }),
      course({ track_id: "FAKE-OTHER", course_code: "FAKE-OTHER-COURSE" }),
    ];
    expect(curriculumTerms(courses, "FAKE-TRACK-1")[0].courses.map((item) => item.course_code)).toEqual([
      "FAKE-BASIC", "FAKE-REQUIRED", "FAKE-ELECTIVE-A", "FAKE-ELECTIVE-B",
    ]);
  });

  it("같은 과목 코드가 두 학기에 있으면 두 칸에 각각 둔다", () => {
    const terms = curriculumTerms([
      course({ course_code: "FAKE-SAME" }),
      course({ semester: 2, course_code: "FAKE-SAME" }),
    ], "FAKE-TRACK-1");
    expect(terms[0].courses[0].course_code).toBe("FAKE-SAME");
    expect(terms[1].courses[0].course_code).toBe("FAKE-SAME");
  });

  it("역량은 이 트랙 행만 원래 순서로, 없으면 빈 배열이다", () => {
    const items = [competency({ competency: "FAKE-첫째" }), competency({ track_id: "FAKE-OTHER" }), competency({ competency: "FAKE-둘째" })];
    expect(trackCompetencies(items, "FAKE-TRACK-1").map((item) => item.competency)).toEqual(["FAKE-첫째", "FAKE-둘째"]);
    expect(trackCompetencies(items, "FAKE-MISSING")).toEqual([]);
  });

  it("로드맵 이름은 40자 경계를 지키고 찾다 추천과 같은 이름을 만든다", () => {
    expect(newRoadmapInputForTrack(track({ name: "FAKE-짧은 이름" }))).toEqual({
      name: "FAKE-짧은 이름 로드맵", track1Id: "FAKE-TRACK-1", track2Id: null, career: "",
    });
    const name40 = `FAKE-${"가".repeat(31)}`;
    const name41 = `${name40}가`;
    expect(newRoadmapInputForTrack(track({ name: name40 })).name).toBe(`${name40} 로드맵`);
    expect(newRoadmapInputForTrack(track({ name: name41 })).name).toBe(`${`FAKE-${"가".repeat(30)}`}… 로드맵`);
    const recommendation = {
      track_id: "FAKE-TRACK-1",
      track_name: name41,
    } as FindResponse["recommendations"][number];
    expect(newRoadmapInputForTrack(track({ name: name41 })).name)
      .toBe(roadmapInputFromRecommendation(recommendation, null).name);
  });

  it("출처·기준일 쌍은 한 번씩, 트랙·역량·과목 순서로 모은다", () => {
    const sourceA = "https://example.com/fake";
    const sourceB = "https://example.com/fake?source=FAKE-B";
    const actualTrack = track({ source: sourceA, as_of: "2026-01-01" });
    const rows = trackSources(
      actualTrack,
      [competency({ source: sourceA }), competency({ source: sourceB, as_of: "2026-02-02" })],
      [course({ source: sourceB, as_of: "2026-02-02" }), course({ source: sourceA, as_of: "2026-03-03" })],
    );
    expect(rows).toEqual([
      { source: sourceA, asOf: "2026-01-01" },
      { source: sourceB, asOf: "2026-02-02" },
      { source: sourceA, asOf: "2026-03-03" },
    ]);
  });
});
