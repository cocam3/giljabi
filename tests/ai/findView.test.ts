import { expect, test, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FindResult from "@/components/find/FindResult";
import { failedMessage, type FindResponse } from "@/lib/ai/find/schemas";
import { findErrorMessage, formatCategory, formatSemester, isLinkableSource, postingLength, roadmapInputFromRecommendation, roadmapInputFromRecommendations } from "@/lib/ai/find/view";
import type { Track } from "@/lib/data/schemas";
import { createRoadmap, validateNewRoadmapInput } from "@/lib/roadmap";
import type { Course } from "@/lib/data/schemas";
import { prefillRecommendedCourses } from "@/lib/roadmap/prefill";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/roadmap/useRoadmapRepository", () => ({ useRoadmapRepository: () => null }));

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
test.each([400, 413, 429, 503])("%i 오류는 서버 문구를 그대로 보여 준다", (status) => {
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

const secondTrack: Track = { ...track, track_id: "FAKE-FIND-T2", name: "가짜트랙B" };
const secondRecommendation = { ...recommendation, track_id: secondTrack.track_id, track_name: secondTrack.name };

test("추천 1·2위 순서로 조합과 직무를 저장할 값을 만든다", () => {
  const input = roadmapInputFromRecommendations([recommendation, secondRecommendation, { ...recommendation, track_id: "FAKE-THIRD" }], "  가짜 직무  ");
  expect(input).toEqual({ name: "가짜트랙A + 가짜트랙B 로드맵", track1Id: track.track_id, track2Id: secondTrack.track_id, career: "가짜 직무" });
  expect(validateNewRoadmapInput(input!, [track, secondTrack])).toEqual({ ok: true });
  expect(JSON.stringify(input)).not.toContain("저장하면 안 되는 공고 원문");
  expect(roadmapInputFromRecommendations([recommendation, secondRecommendation], "  가짜 직무  ")).toEqual(input);
});

test("추천이 2개 미만이면 조합을 만들지 않는다", () => {
  expect(roadmapInputFromRecommendations([], "직무")).toBeNull();
  expect(roadmapInputFromRecommendations([recommendation], "직무")).toBeNull();
});

test("공고 조합도 희망 진로와 공고 원문을 저장하지 않는다", () => {
  const input = roadmapInputFromRecommendations([recommendation, secondRecommendation], null);
  expect(input?.career).toBe("");
  expect(Object.keys(input!).sort()).toEqual(["career", "name", "track1Id", "track2Id"]);
});

test.each([
  ["가".repeat(50), "나".repeat(50)],
  ["짧음", "😀".repeat(50)],
  ["👩‍💻".repeat(20), "짧음"],
  ["👨‍👩‍👧‍👦".repeat(4), "👨‍👩‍👧‍👦".repeat(4)],
])("긴 조합 이름도 두 트랙과 조합 이모지를 남기고 40자 안으로 줄인다", (firstName, secondName) => {
  const input = roadmapInputFromRecommendations([
    { ...recommendation, track_name: firstName }, { ...secondRecommendation, track_name: secondName },
  ], "가".repeat(101))!;
  expect(input.name.length).toBeLessThanOrEqual(40);
  expect(input.name).toContain(" + ");
  expect(input.name).toMatch(/ 로드맵$/);
  const names = input.name.slice(0, -4).split(" + ");
  expect(names.every((name) => name.length > 1)).toBe(true);
  for (const [index, original] of [firstName, secondName].entries()) {
    const shown = names[index].replace(/…$/, "");
    expect(original.startsWith(shown)).toBe(true);
    expect(Array.from(new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(original)).some(({ index: start }) => start === shown.length) || shown === original).toBe(true);
  }
  expect(input.career).toHaveLength(100);
  expect(validateNewRoadmapInput(input, [track, secondTrack])).toEqual({ ok: true });
});

const csvCourses: Course[] = [
  { track_id: track.track_id, course_code: "FAKE-CSV-1", course_name: "가짜 CSV 과목 하나", credits: 3, year: 1, semester: 2, category: "전필", source: track.source, as_of: track.as_of },
  { track_id: secondTrack.track_id, course_code: "FAKE-CSV-2", course_name: "가짜 CSV 과목 둘", credits: 2, year: 2, semester: 1, category: "전선", source: secondTrack.source, as_of: secondTrack.as_of },
];

test("조합은 AI 추천 과목 대신 CSV의 두 트랙 과목을 채운 채 저장할 수 있다", () => {
  const input = roadmapInputFromRecommendations([recommendation, secondRecommendation], "가짜 직무")!;
  const filled = prefillRecommendedCourses(createRoadmap(input), csvCourses, (() => { let id = 0; return () => `FAKE-SAVED-${++id}`; })());
  expect(filled.roadmap).toMatchObject({ track1Id: track.track_id, track2Id: secondTrack.track_id, career: "가짜 직무", isPublic: false });
  expect(filled.roadmap.items.map((item) => item.kind === "course" ? item.courseCode : "")).toEqual(["FAKE-CSV-1", "FAKE-CSV-2"]);
  expect(JSON.stringify(filled.roadmap)).not.toContain("저장하면 안 되는 공고 원문");
});

function renderResult(recommendations: FindResponse["recommendations"], courses = csvCourses) {
  return renderToStaticMarkup(createElement(FindResult, {
    result: { recommendations, extracted: [], notices: [] },
    context: { tab: "job", jobTitle: "가짜 직무" }, onEdit: () => {}, courses, tracks: [track, secondTrack],
  }));
}

test("추천이 0·1개면 조합 버튼이 없고 기존 카드 버튼은 남긴다", () => {
  expect(renderResult([])).not.toContain("추천 1·2위로 로드맵 만들기");
  const html = renderResult([recommendation]);
  expect(html).not.toContain("추천 1·2위로 로드맵 만들기");
  expect(html).toContain("이 트랙으로 로드맵 만들기");
});

test("추천이 2개면 조합 버튼과 근거 첫 줄을 카드보다 먼저 안전한 텍스트로 보인다", () => {
  const html = renderResult([
    { ...recommendation, reasons: [{ ...recommendation.reasons[0], text: "<script>가짜 첫 줄</script>\n가짜 둘째 줄" }] },
    { ...secondRecommendation, reasons: [{ ...secondRecommendation.reasons[0], text: "가짜 둘째 트랙 근거\r\n다음 줄" }] },
  ]);
  expect(html.indexOf("추천 1·2위로 로드맵 만들기")).toBeLessThan(html.indexOf("이 트랙으로 로드맵 만들기"));
  const summary = html.slice(html.indexOf('aria-label="추천 1·2위 근거"'), html.indexOf("</ul>"));
  expect(summary).toContain("&lt;script&gt;가짜 첫 줄&lt;/script&gt;");
  expect(summary).toContain("가짜 둘째 트랙 근거");
  expect(summary).not.toContain("가짜 둘째 줄");
  expect(summary).not.toContain("다음 줄");
  expect(html).toContain("두 트랙의 권장 과목 2개");
});

test("찾다 화면에서도 200개 상한과 빠지는 수를 미리 안내한다", () => {
  const manyCourses = Array.from({ length: 205 }, (_, index) => ({ ...csvCourses[index % 2], course_code: `FAKE-CAP-${index}` }));
  const html = renderResult([recommendation, secondRecommendation], manyCourses);
  expect(html).toContain("두 트랙의 권장 과목 200개");
  expect(html).toContain("항목은 200개까지 저장할 수 있어 5개는 넣지 않아요.");
});
