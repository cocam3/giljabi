import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { generateStructured, withEvaluationClient, type Provider } from "@/lib/ai/client";
import { redact } from "@/lib/ai/find/redact";

const sdk = vi.hoisted(() => {
  class RateLimitError extends Error {}
  return { anthropic: vi.fn(), openai: vi.fn(), gemini: vi.fn(), constructAnthropic: vi.fn(), constructOpenAI: vi.fn(), RateLimitError };
});
vi.mock("@google/genai", () => ({ ApiError: class extends Error {}, GoogleGenAI: class { models = { generateContent: sdk.gemini }; } }));
vi.mock("@anthropic-ai/sdk", () => ({ RateLimitError: sdk.RateLimitError, default: class {
  constructor(options: unknown) { sdk.constructAnthropic(options); }
  messages = { create: sdk.anthropic };
} }));
vi.mock("openai", () => ({ RateLimitError: sdk.RateLimitError, default: class {
  constructor(options: unknown) { sdk.constructOpenAI(options); }
  responses = { create: sdk.openai };
} }));
const request = { system: "가짜 시스템", user: redact("가짜 입력").text, jsonSchema: { type: "object" } };
const run = (provider: Provider, model = "fake-model") => withEvaluationClient({ provider, model }, () => generateStructured(request));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ANTHROPIC_API_KEY", "fake-anthropic"); vi.stubEnv("OPENAI_API_KEY", "fake-openai");
  sdk.anthropic.mockResolvedValue({ content: [{ type: "text", text: '{"ok":true}' }], stop_reason: "end_turn",
    usage: { input_tokens: 10, output_tokens: 4, cache_read_input_tokens: 3, cache_creation_input_tokens: 2 } });
  sdk.openai.mockResolvedValue({ status: "completed", output: [], output_text: '{"ok":true}', usage: { input_tokens: 10, output_tokens: 4 } });
});
afterEach(() => vi.unstubAllEnvs());

test("Anthropic에 구조화 출력·20초·4096토큰·자동 재시도 금지를 전달한다", async () => {
  expect(await run("anthropic", "claude-haiku-5-5")).toEqual({ json: { ok: true }, stopReason: "STOP", usage: { inputTokens: 15, outputTokens: 4 } });
  expect(sdk.constructAnthropic).toHaveBeenCalledWith({ apiKey: "fake-anthropic", timeout: 20000, maxRetries: 0 });
  expect(sdk.anthropic).toHaveBeenCalledWith({ model: "claude-haiku-5-5", system: request.system,
    messages: [{ role: "user", content: request.user }], max_tokens: 4096,
    output_config: { format: { type: "json_schema", schema: request.jsonSchema } } }, { signal: expect.any(AbortSignal) });
});
test("OpenAI에 strict JSON Schema·저장 금지·20초·출력 상한을 전달한다", async () => {
  expect(await run("openai", "gpt-6-luna")).toEqual({ json: { ok: true }, stopReason: "STOP", usage: { inputTokens: 10, outputTokens: 4 } });
  expect(sdk.constructOpenAI).toHaveBeenCalledWith({ apiKey: "fake-openai", timeout: 20000, maxRetries: 0 });
  expect(sdk.openai).toHaveBeenCalledWith({ model: "gpt-6-luna", instructions: request.system, input: request.user,
    store: false, max_output_tokens: 4096, text: { format: { type: "json_schema", name: "find_tracks", strict: true, schema: request.jsonSchema } } }, { signal: expect.any(AbortSignal) });
});
test.each(["anthropic", "openai"] as const)("%s: 429와 일반 오류를 안전한 코드로 바꾼다", async (provider) => {
  const generate = provider === "anthropic" ? sdk.anthropic : sdk.openai;
  generate.mockRejectedValueOnce(new sdk.RateLimitError("가짜 민감 원문"));
  await expect(run(provider)).rejects.toMatchObject({ status: 503, code: "rate_limit" });
  expect(generate).toHaveBeenCalledTimes(1);
  generate.mockRejectedValueOnce(new Error("가짜 키·원문"));
  await expect(run(provider)).rejects.toMatchObject({ status: 502, code: "provider_error", message: "추천을 만들지 못했어요. 잠시 뒤 다시 해 주세요" });
});
test.each(["anthropic", "openai"] as const)("%s: 키가 없으면 SDK 생성 전에 거절한다", async (provider) => {
  vi.stubEnv(provider === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY", "");
  await expect(run(provider)).rejects.toMatchObject({ code: "not_configured" });
  expect(sdk.constructAnthropic).not.toHaveBeenCalled(); expect(sdk.constructOpenAI).not.toHaveBeenCalled();
});
test("거절·잘린 결과는 본문을 읽지 않는다", async () => {
  sdk.anthropic.mockResolvedValue({ stop_reason: "max_tokens", usage: { input_tokens: 1, output_tokens: 1 },
    get content() { throw new Error("읽으면 안 됨"); } });
  expect(await run("anthropic")).toMatchObject({ stopReason: "MAX_TOKENS", json: undefined });
  sdk.openai.mockResolvedValue({ status: "completed", output: [{ type: "message", content: [{ type: "refusal" }] }],
    get output_text() { throw new Error("읽으면 안 됨"); } });
  expect(await run("openai")).toMatchObject({ stopReason: "refusal", json: undefined });
});
test("서로 겹친 평가 호출의 회사 선택은 분리되고 종료 후 기본 Gemini로 돌아간다", async () => {
  await Promise.all([run("anthropic"), run("openai")]);
  expect(sdk.anthropic).toHaveBeenCalledTimes(1); expect(sdk.openai).toHaveBeenCalledTimes(1);
  vi.stubEnv("GEMINI_API_KEY", "");
  await expect(generateStructured(request)).rejects.toMatchObject({ code: "not_configured" });
});
test("Gemini 평가 모델 선택과 별도 생각 토큰을 사용량에 반영한다", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fake-gemini");
  sdk.gemini.mockResolvedValue({ text: "{}", candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 3 } });
  expect(await run("gemini", "gemini-3.5-flash-lite")).toMatchObject({ usage: { inputTokens: 10, outputTokens: 7 } });
  expect(sdk.gemini).toHaveBeenCalledWith(expect.objectContaining({ model: "gemini-3.5-flash-lite" }));
});
