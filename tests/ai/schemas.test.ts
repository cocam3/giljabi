import { describe, expect, test } from "vitest";
import { aiFindOutputSchema, findRequestSchema, notices } from "@/lib/ai/find/schemas";

describe("찾다 입력 경계값", () => {
  test("공고 5,000자는 그대로 사용한다", () => {
    const input = findRequestSchema.parse({ jobPosting: "가".repeat(5000) });
    expect(input.jobPosting).toHaveLength(5000);
    expect(input.notices).toEqual([]);
  });
  test("공고 5,001자는 앞 5,000자와 안내를 남긴다", () => {
    const input = findRequestSchema.parse({ jobPosting: "가".repeat(5000) + "나" });
    expect(input.jobPosting).toBe("가".repeat(5000));
    expect(input.notices).toEqual([notices.truncated]);
  });
  test("이모지를 글자 단위로 잘라 보존한다", () => {
    const input = findRequestSchema.parse({ jobPosting: "가".repeat(4999) + "😀끝" });
    expect(input.jobPosting).toBe("가".repeat(4999) + "😀");
  });
  test("직무 또는 공고는 필수다", () => {
    const result = findRequestSchema.safeParse({ interests: ["가짜관심"] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("희망 직무나 채용공고 중 하나는 입력해 주세요");
  });
  test.each([{}, { jobTitle: " " }, { jobPosting: "\u0000" }, { jobTitle: "가".repeat(51) },
    { jobTitle: "직무", interests: Array(6).fill("관심") }, { jobTitle: "직무", interests: [""] },
    { jobTitle: "직무", interests: ["가".repeat(21)] }, { jobTitle: "직무", studentName: "가짜이름" },
  ])("잘못된 입력을 거부한다: %j", (input) => {
    expect(findRequestSchema.safeParse(input).success).toBe(false);
  });
  test("제어 문자를 지우고 줄바꿈과 탭은 남긴다", () => {
    expect(findRequestSchema.parse({ jobTitle: " \u0000가짜\u007f직무\n\t설계 " }).jobTitle).toBe("가짜직무\n\t설계");
  });
  test("직무 50자, 관심 5개·각 20자는 허용한다", () => {
    expect(findRequestSchema.safeParse({ jobTitle: "가".repeat(50), interests: Array(5).fill("나".repeat(20)) }).success).toBe(true);
  });
});

test("AI 출력의 배열 크기·번호·순번·추가 필드를 검사한다", () => {
  const recommendation = { track_ref: "T1", fit: "높음", matches: [{ extracted_index: 0, competency_ref: "C1" }], course_refs: ["K1"] };
  const output = { extracted: [{ label: "가짜역량", quote: "가짜인용" }], recommendations: [recommendation] };
  expect(aiFindOutputSchema.safeParse(output).success).toBe(true);
  for (const invalid of [
    { ...output, extracted: Array(9).fill(output.extracted[0]) },
    { ...output, recommendations: Array(4).fill(recommendation) },
    { ...output, recommendations: [{ ...recommendation, matches: [] }] },
    { ...output, recommendations: [{ ...recommendation, matches: [{ extracted_index: -1, competency_ref: "C1" }] }] },
    { ...output, recommendations: [{ ...recommendation, course_refs: Array(6).fill("K1") }] },
    { ...output, recommendations: [{ ...recommendation, track_ref: "FAKE" }] },
    { ...output, invented: "가짜이름" },
  ]) expect(aiFindOutputSchema.safeParse(invalid).success).toBe(false);
});
