import { expect, expectTypeOf, test } from "vitest";
import { redact, type RedactedText } from "@/lib/ai/find/redact";
import type { generateStructured } from "@/lib/ai/client";

test.each(["fake@example.com", "010-1234-5678", "01012345678", "02-123-4567", "2412345", "1234567890"])(
  "AI로 보낼 값에서 %s를 가린다", (pii) => {
    const result = redact(`가짜정보 ${pii} SQL`);
    expect(result.text).not.toContain(pii);
    expect(result.text).toContain("[가림]");
    expect(result.changed).toBe(true);
  },
);
test("연도·금액·짧은 숫자는 보존한다", () => {
  expect(redact("2026년 연봉 3,000만원 123456")).toEqual({ text: "2026년 연봉 3,000만원 123456", changed: false });
});
test("일반 문자열은 AI 호출의 user 타입에 들어갈 수 없다", () => {
  expectTypeOf<string>().not.toExtend<RedactedText>();
  expectTypeOf<Parameters<typeof generateStructured>[0]["user"]>().toEqualTypeOf<RedactedText>();
  expectTypeOf(redact("가짜직무").text).toExtend<Parameters<typeof generateStructured>[0]["user"]>();
});
