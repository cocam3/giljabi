import { expect, test } from "vitest";
import { failedMessage } from "@/lib/ai/find/schemas";
import { findErrorMessage, formatCategory, formatSemester, isLinkableSource, postingLength } from "@/lib/ai/find/view";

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
