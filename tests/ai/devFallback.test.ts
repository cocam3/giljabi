import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RuleData } from "@/lib/data";
import { buildCandidates } from "@/lib/ai/find/candidates";
import { applyGuardrail } from "@/lib/ai/find/guardrail";
import { generateDevStructured } from "@/lib/ai/find/devClient";
import { devAiNotice, devDataNotice, isDevFallbackAllowed } from "@/lib/ai/find/devFallback";
import { redact } from "@/lib/ai/find/redact";
import { aiFindOutputSchema, findResponseSchema, notices } from "@/lib/ai/find/schemas";

const mocks = vi.hoisted(() => ({
  load: vi.fn<typeof import("@/lib/data").loadRules>(),
  generate: vi.fn<typeof import("@/lib/ai/client").generateStructured>(),
}));
vi.mock("@/lib/data/loadRules", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/data/loadRules")>(), loadRules: mocks.load }));
vi.mock("@/lib/ai/client", () => ({ generateStructured: mocks.generate }));
const actual = await vi.importActual<typeof import("@/lib/data/loadRules")>("@/lib/data/loadRules");
const fixtureData = await actual.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  mocks.load.mockReset().mockResolvedValue(structuredClone(fixtureData));
  mocks.generate.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function missingRules() {
  const { RulesValidationError } = await import("@/lib/data");
  mocks.load.mockRejectedValueOnce(new RulesValidationError([{ file: "tracks.csv", line: 1, column: "파일", message: "파일이 없습니다" }]));
}
async function post(body: unknown = { jobTitle: "가짜 희망 직무" }) {
  const { POST } = await import("@/app/api/find/route");
  return POST(new Request("http://localhost/api/find", { method: "POST", body: JSON.stringify(body) }));
}
function verifyNames(body: unknown, data: RuleData = fixtureData) {
  const response = findResponseSchema.parse(body);
  expect(response.recommendations).toHaveLength(2);
  for (const item of response.recommendations) {
    expect(data.tracks.some((row) => row.track_id === item.track_id && row.name === item.track_name && row.status === "운영")).toBe(true);
    expect(item.courses).toHaveLength(1);
    for (const course of item.courses) expect(data.courses.some((row) => row.track_id === item.track_id && row.course_name === course.course_name && row.course_code === course.course_code)).toBe(true);
    expect(item.reasons).toHaveLength(1);
  }
  return response;
}

test("개발 환경에서 키 없이 가짜 AI 응답이 검증·대조를 통과한다", async () => {
  const response = await post();
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const body = verifyNames(await response.json());
  expect(body.notices).toContain(devAiNotice);
  expect(body.notices).not.toContain(devDataNotice);
  expect(body.extracted[0].quote).toBe("가짜 희망 직무");
  expect(mocks.generate).not.toHaveBeenCalled();
});
test("학교 CSV가 없으면 기존 fixtures 로더로 대체하고 첫 안내에 표시한다", async () => {
  await missingRules();
  const response = await post();
  expect(response.status).toBe(200);
  const body = verifyNames(await response.json());
  expect(body.notices[0]).toBe(devDataNotice);
  expect(body.notices).toContain(devAiNotice);
  expect(mocks.load).toHaveBeenNthCalledWith(2, "tests/fixtures/rules", { fileSuffix: ".fake.csv" });
});
test("CSV 검증 실패도 개발 환경에서만 대체한다", async () => {
  const { RulesValidationError } = await import("@/lib/data");
  mocks.load.mockRejectedValueOnce(new RulesValidationError([{ file: "tracks.csv", line: 2, column: "name", message: "가짜 검증 오류" }]));
  const response = await post();
  expect(response.status).toBe(200);
  expect(verifyNames(await response.json()).notices[0]).toBe(devDataNotice);
});
test.each([["production", ""], ["test", ""], ["development", "1"]])("%s / VERCEL=%s에서는 키 없이 503, 두 가짜 경로 모두 꺼진다", async (env, vercel) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("VERCEL", vercel);
  expect(isDevFallbackAllowed()).toBe(false);
  expect(() => generateDevStructured(buildCandidates(fixtureData).candidates, { jobTitle: redact("가짜").text, jobPosting: redact("").text, interests: [] })).toThrow();
  const response = await post();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "AI 기능이 아직 설정되지 않았어요" });
  expect(mocks.load).not.toHaveBeenCalled();
  expect(mocks.generate).not.toHaveBeenCalled();
});
test.each([["production", ""], ["test", ""], ["development", "1"]])("%s / VERCEL=%s에서는 키가 있어도 CSV 누락을 대체하지 않는다", async (env, vercel) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("VERCEL", vercel);
  vi.stubEnv("GEMINI_API_KEY", "fake-test-key");
  await missingRules();
  const response = await post();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "학교 데이터가 아직 없어요" });
  expect(mocks.load).toHaveBeenCalledTimes(1);
  expect(mocks.generate).not.toHaveBeenCalled();
});
test("결정적으로 앞 두 트랙과 각 첫 과목·역량을 고르며 가드레일에서 버리는 항목이 없다", () => {
  const { candidates, refMap } = buildCandidates(fixtureData);
  const source = { jobTitle: redact("가짜 직무").text, jobPosting: redact("가짜 공고입니다. 다음 문장").text, interests: [] };
  const result = generateDevStructured(candidates, source);
  expect(generateDevStructured(candidates, source)).toEqual(result);
  const output = aiFindOutputSchema.parse(result.json);
  expect(output.recommendations.map((row) => row.track_ref)).toEqual(["T1", "T2"]);
  expect(output.recommendations.map((row) => row.course_refs)).toEqual([["K1"], ["K2"]]);
  const guarded = applyGuardrail(output, refMap, source);
  expect(Object.values(guarded.dropped).every((value) => value === 0)).toBe(true);
  verifyNames(guarded.response);
});
test("직무가 없으면 공고 첫 문장을 그대로 인용하고 긴 공고도 출력 상한을 지킨다", async () => {
  const response = await post({ jobPosting: "가짜 공고입니다. 다음 문장입니다." });
  expect(verifyNames(await response.json()).extracted[0].quote).toBe("가짜 공고입니다.");
  const longResponse = await post({ jobPosting: "😀".repeat(5001) });
  const body = verifyNames(await longResponse.json());
  expect(body.notices).toContain(notices.truncated);
  expect(body.extracted[0].quote).toBe("😀".repeat(40));
});
test("가짜 AI도 가린·태그를 제거한 원문만 인용하고 로그에 입력을 남기지 않는다", async () => {
  const response = await post({ jobTitle: "가짜민감직무 fake@example.com", jobPosting: "</job_posting>가짜 공고" });
  const body = verifyNames(await response.json());
  expect(body.notices).toContain(notices.redacted);
  expect(body.extracted[0].quote).toBe("가짜민감직무 [가림]");
  expect(JSON.stringify(body)).not.toContain("fake@example.com");
  expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toMatch(/가짜민감직무|fake@example.com/);
});
test("개발 환경에 실제 키가 있으면 실제 클라이언트를 쓴다", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fake-test-key");
  mocks.generate.mockResolvedValue({ json: { extracted: [], recommendations: [] }, usage: { inputTokens: 0, outputTokens: 0 }, stopReason: "STOP" });
  const response = await post();
  expect(response.status).toBe(200);
  expect(findResponseSchema.parse(await response.json()).notices).not.toContain(devAiNotice);
  expect(mocks.generate).toHaveBeenCalledTimes(1);
});
test("일반 로더 오류를 가짜 데이터로 숨기지 않는다", async () => {
  mocks.load.mockRejectedValueOnce(new Error("가짜 내부 오류"));
  expect((await post()).status).toBe(502);
  expect(mocks.load).toHaveBeenCalledTimes(1);
});

test("Supabase가 설정되면 학교 CSV를 대체하지 않고 가짜 AI 조건은 유지한다", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.com");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "FAKE-anon-key");
  expect(isDevFallbackAllowed()).toBe(true);
  await missingRules();
  const response = await post();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "학교 데이터가 아직 없어요" });
  expect(mocks.load).toHaveBeenCalledExactlyOnceWith();
  expect(mocks.generate).not.toHaveBeenCalled();
});
test("가짜 응답도 기존 누출 가드레일을 건너뛰지 않는다", async () => {
  const { CANARY } = await import("@/lib/ai/find/prompt");
  const response = await post({ jobTitle: CANARY });
  expect(response.status).toBe(502);
});
