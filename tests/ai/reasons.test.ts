import { expect, test } from "vitest";
import { loadRules } from "@/lib/data";
import { buildCandidates } from "@/lib/ai/find/candidates";
import { applyGuardrail } from "@/lib/ai/find/guardrail";
import { makeReason } from "@/lib/ai/find/reasons";
import { redact } from "@/lib/ai/find/redact";

test("인용과 데이터 역량을 정해진 템플릿에 넣는다", () => {
  expect(makeReason("가짜 공고 인용", "가짜역량")).toBe('공고의 "가짜 공고 인용" 부분이 이 트랙의 "가짜역량" 역량과 맞아요');
});
test("40자를 넘는 인용은 글자 단위로 줄여 보여 준다", () => {
  expect(makeReason("😀".repeat(41), "가짜역량")).toContain(`"${"😀".repeat(40)}…"`);
  expect(makeReason("가".repeat(40), "가짜역량")).not.toContain("…");
});
test("검증 실패한 인용으로 이유를 만들지 않고 전체 검증 인용은 보존한다", async () => {
  const data = await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
  const quote = "가".repeat(41);
  const { response } = applyGuardrail({
    extracted: [{ label: "가짜역량", quote: "원문에 없는 인용" }, { label: "가짜역량", quote }],
    recommendations: [{ track_ref: "T1", fit: "보통", matches: [
      { extracted_index: 0, competency_ref: "C1" }, { extracted_index: 1, competency_ref: "C1" },
    ], course_refs: [] }],
  }, buildCandidates(data).refMap, { jobTitle: redact(quote).text, jobPosting: redact("").text, interests: [] });
  expect(response.recommendations[0].reasons).toHaveLength(1);
  expect(response.recommendations[0].reasons[0]).toMatchObject({ posting_quote: quote, competency: data.competencies[0].competency });
  expect(response.recommendations[0].reasons[0].text).toContain("…");
});
