import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { redact } from "@/lib/ai/find/redact";

const sdk = vi.hoisted(() => {
  const generate = vi.fn();
  const construct = vi.fn();
  class FakeApiError extends Error { constructor(public status: number) { super("가짜 SDK 오류"); } }
  return { generate, construct, FakeApiError };
});
vi.mock("@google/genai", () => ({
  ApiError: sdk.FakeApiError,
  GoogleGenAI: class { constructor(options: unknown) { sdk.construct(options); } models = { generateContent: sdk.generate }; },
}));

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "fake-key");
  sdk.construct.mockClear();
  sdk.generate.mockReset().mockResolvedValue({ text: '{"extracted":[],"recommendations":[]}', candidates: [{ finishReason: "STOP" }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3 } });
});
afterEach(() => vi.unstubAllEnvs());
const args = { system: "가짜 시스템", user: redact("가짜직무").text, jsonSchema: { type: "object" } };

test("구조화 JSON·20초 제한·출력 상한·재시도 금지·자동 이어쓰기 금지를 SDK에 전달한다", async () => {
  const { generateStructured } = await import("@/lib/ai/client");
  const result = await generateStructured(args);
  expect(sdk.construct).toHaveBeenCalledWith({ apiKey: "fake-key" });
  expect(sdk.generate).toHaveBeenCalledWith({
    model: "gemini-3.8-flash", contents: args.user,
    config: {
      systemInstruction: args.system, responseMimeType: "application/json", responseJsonSchema: args.jsonSchema,
      httpOptions: { timeout: 20000, retryOptions: { attempts: 1 } }, abortSignal: expect.any(AbortSignal),
      maxOutputTokens: 4096, candidateCount: 1, automaticContinuation: false,
    },
  });
  expect(result).toEqual({ json: { extracted: [], recommendations: [] }, stopReason: "STOP", usage: { inputTokens: 12, outputTokens: 3 } });
});
test("키가 없으면 SDK를 만들지 않고 503이다", async () => {
  vi.stubEnv("GEMINI_API_KEY", "");
  const { generateStructured } = await import("@/lib/ai/client");
  await expect(generateStructured(args)).rejects.toMatchObject({ status: 503, code: "not_configured" });
  expect(sdk.construct).not.toHaveBeenCalled();
});
test("SDK 429는 재시도 없이 503이고 SDK 오류 메시지는 내보내지 않는다", async () => {
  sdk.generate.mockRejectedValue(new sdk.FakeApiError(429));
  const { generateStructured } = await import("@/lib/ai/client");
  await expect(generateStructured(args)).rejects.toMatchObject({ status: 503, code: "rate_limit", message: "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 주세요" });
  expect(sdk.generate).toHaveBeenCalledTimes(1);
});
test("시간 초과·일반 SDK 오류는 안전한 502다", async () => {
  sdk.generate.mockRejectedValue(new Error("가짜 원문과 키"));
  const { generateStructured } = await import("@/lib/ai/client");
  await expect(generateStructured(args)).rejects.toMatchObject({ status: 502, code: "provider_error" });
});
test("잘못된 JSON은 호출자가 스키마 재시도 여부를 판단하게 둔다", async () => {
  sdk.generate.mockResolvedValue({ text: "{", candidates: [{ finishReason: "STOP" }] });
  const { generateStructured } = await import("@/lib/ai/client");
  expect(await generateStructured(args)).toMatchObject({ json: "{", stopReason: "STOP" });
});
test("거절·잘린 응답의 텍스트는 읽지 않는다", async () => {
  const { generateStructured } = await import("@/lib/ai/client");
  for (const response of [{ promptFeedback: { blockReason: "SAFETY" } }, { candidates: [{ finishReason: "MAX_TOKENS" }] }]) {
    sdk.generate.mockResolvedValue({ ...response, get text() { throw new Error("읽으면 안 됨"); } });
    expect((await generateStructured(args)).json).toBeUndefined();
  }
});
