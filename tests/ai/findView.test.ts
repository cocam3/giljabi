import { expect, test } from "vitest";
import { failedMessage, type FindResponse } from "@/lib/ai/find/schemas";
import { findErrorMessage, formatCategory, formatSemester, isLinkableSource, postingLength, roadmapInputFromRecommendation } from "@/lib/ai/find/view";
import type { Track } from "@/lib/data/schemas";
import { createRoadmap, validateNewRoadmapInput } from "@/lib/roadmap";

test.each([["전기", "전공기초"], ["전필", "전공필수"], ["전선", "전공선택"], ["알 수 없음", "알 수 없음"], ["toString", "toString"]])("이수구분 %s를 풀어 쓴다", (category, expected) => {
  expect(formatCategory(category)).toBe(expected);
});
test("학년과 학기를 표시한다", () => {
  expect(formatSemester(2, 1)).toBe("2학년 1학기");
  expect(formatSemester(4, 2)).toBe("4학년 2학기");
});
test.each([0, 1234, 5000, 5001])("공고 %i자의 표시와 상한 안내를 판정한다", (length) => {
  expect(postingLength("가".repeat(length))).toEqual({ label: `${length.toLocaleString("ko-KR")} / 5,000자`, overLimit: length > 5000 });
});
test("글자 수는 서버와 같이 이모지를 한 글자로 센다", () => {
  expect(postingLength("😀".repeat(5000))).toEqual({ label: "5,000 / 5,000자", overLimit: false });
});
test.each(["javascript:alert(1)", "data:text/html,hello", "http://example.com", "//example.com", "https:", "https://", " https://example.com"])("%s 출처는 링크가 아니다", (source) => {
  expect(isLinkableSource(source)).toBe(false);
});
test("정상 HTTPS 출처는 링크다", () => {
  expect(isLinkableSource("https://example.com/fake?q=1")).toBe(true);
});
test.each([400, 413, 503])("%i 오류는 서버 문구를 그대로 보여 준다", (status) => {
  expect(findErrorMessage(status, { error: "서버 안내 <script>" })).toBe("서버 안내 <script>");
});
test("오류 응답 형식이 틀려도 기본 안내를 반환한다", () => {
  for (const body of [null, "오류", {}, { error: 123 }, { error: " " }]) {
    expect(findErrorMessage(503, body)).toBe("AI 기능이 아직 준비되지 않았어요");
    expect(findErrorMessage(400, body)).toBe(failedMessage);
  }
  expect(findErrorMessage(502, { error: "내부 오류" })).toBe(failedMessage);
  expect(findErrorMessage()).toBe("연결이 끊겼어요. 다시 시도해 주세요");
});

const track: Track = {
  track_id: "FAKE-FIND-T1", name: "가짜트랙A", college: "가짜 단과대",
  day_night: "주간", status: "운영", source: "https://example.com/fake", as_of: "2026-12-02",
};
const recommendation: FindResponse["recommendations"][number] = {
  track_id: track.track_id, track_name: track.name, college: track.college, fit: "높음",
  reasons: [{ text: "가짜 추천 이유", posting_label: "가짜 역량", posting_quote: "저장하면 안 되는 공고 원문", competency: "가짜 역량", career: "가짜 진로" }],
  courses: [{ course_code: "FAKE-COURSE", course_name: "가짜 과목", category: "전선", credits: 3, year: 1, semester: 1 }],
  sources: [track.source], as_of: track.as_of,
};

test("추천 트랙과 요청한 직무로 빈 비공개 로드맵을 만든다", () => {
  const input = roadmapInputFromRecommendation(recommendation, "  데이터 분석가  ");
  expect(input).toEqual({ name: "가짜트랙A 로드맵", track1Id: track.track_id, track2Id: null, career: "데이터 분석가" });
  expect(validateNewRoadmapInput(input, [track])).toEqual({ ok: true });
  const roadmap = createRoadmap(input);
  expect(roadmap).toMatchObject({ ...input, items: [], isPublic: false });
  expect(roadmap.fiveYearPlan).toEqual(Array.from({ length: 5 }, () => ({ chips: [], text: "" })));
  expect(roadmapInputFromRecommendation(recommendation, "  데이터 분석가  ")).toEqual(input);
});

test.each([
  ["가".repeat(36), `${"가".repeat(36)} 로드맵`],
  ["가".repeat(37), `${"가".repeat(35)}… 로드맵`],
  ["가".repeat(38), `${"가".repeat(35)}… 로드맵`],
  ["😀".repeat(18), `${"😀".repeat(18)} 로드맵`],
  ["😀".repeat(19), `${"😀".repeat(17)}… 로드맵`],
  [`${"가".repeat(34)}👩‍💻끝`, `${"가".repeat(34)}… 로드맵`],
  ["👨‍👩‍👧‍👦".repeat(4), `${"👨‍👩‍👧‍👦".repeat(3)}… 로드맵`],
])("트랙 이름 %s의 경계와 조합 이모지를 보존한다", (trackName, expected) => {
  const input = roadmapInputFromRecommendation({ ...recommendation, track_name: trackName }, "직무");
  expect(input.name).toBe(expected);
  expect(input.name.length).toBeLessThanOrEqual(40);
  expect(validateNewRoadmapInput(input, [track])).toEqual({ ok: true });
  expect(createRoadmap(input).name).toBe(expected);
});

test.each([
  ["가".repeat(100), "가".repeat(100)],
  [`  ${"가".repeat(101)}  `, "가".repeat(100)],
  ["😀".repeat(51), "😀".repeat(50)],
  [`${"가".repeat(99)}👩‍💻`, "가".repeat(99)],
  ["   ", ""],
])("직무를 공백 제거 후 저장 가능한 100자 안으로 줄인다: %s", (jobTitle, expected) => {
  const input = roadmapInputFromRecommendation(recommendation, jobTitle);
  expect(input.career).toBe(expected);
  expect(validateNewRoadmapInput(input, [track])).toEqual({ ok: true });
  expect(createRoadmap(input).career).toBe(expected);
});

test("공고 탭은 희망 진로가 비고 인용·추천 과목도 저장하지 않는다", () => {
  const input = roadmapInputFromRecommendation(recommendation, null);
  expect(input.career).toBe("");
  expect(validateNewRoadmapInput(input, [track])).toEqual({ ok: true });
  const roadmap = createRoadmap(input);
  expect(roadmap.items).toEqual([]);
  expect(JSON.stringify(roadmap)).not.toContain("저장하면 안 되는 공고 원문");
  expect(Object.keys(input).sort()).toEqual(["career", "name", "track1Id", "track2Id"]);
});

test("같은 트랙으로 여러 번 만들면 서로 다른 로드맵이 된다", () => {
  const input = roadmapInputFromRecommendation(recommendation, "직무");
  expect(createRoadmap(input).id).not.toBe(createRoadmap(input).id);
});
