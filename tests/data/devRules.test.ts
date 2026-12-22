import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { loadRules, RulesValidationError } from "@/lib/data/loadRules";
import { devDataNotice, isDevRulesFallbackAllowed, loadRulesWithDevFallback } from "@/lib/data";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import { loadRoadmapRules } from "@/app/roadmaps/loadRoadmapRules";

vi.mock("@/lib/data/loadRules", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/data/loadRules")>(), loadRules: vi.fn(),
}));
const actual = await vi.importActual<typeof import("@/lib/data/loadRules")>("@/lib/data/loadRules");
const fixtures = await actual.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
const validationError = () => new RulesValidationError([
  { file: "tracks.csv", line: 1, column: "파일", message: "파일이 없습니다" },
]);

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.mocked(loadRules).mockReset().mockResolvedValue(structuredClone(fixtures));
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

test("실제 학교 데이터를 먼저 읽고 가짜 데이터로 표시하지 않는다", async () => {
  const data = { ...fixtures, courses: [] };
  vi.mocked(loadRules).mockResolvedValue(data);
  expect(await loadRulesWithDevFallback()).toEqual({ data, isFake: false });
  expect(loadRules).toHaveBeenCalledExactlyOnceWith();
  expect(console.warn).not.toHaveBeenCalled();
});

test.each([1, 6])("검증 오류 %i개이면 가짜 CSV를 읽고 앞 5개까지 한 번 경고한다", async (issueCount) => {
  const issues = Array.from({ length: issueCount }, (_, index) => ({
    file: "tracks.csv", line: index + 2, column: "track_id",
    message: "파일 안에서 중복된 값입니다",
  }));
  const error = new RulesValidationError(issues.map((issue) => ({
    ...issue, message: `${issue.message} (입력값: "FAKE-셀값")`, value: "FAKE-셀값",
  })));
  vi.mocked(loadRules).mockRejectedValueOnce(error);
  expect(isDevRulesFallbackAllowed()).toBe(true);
  expect(await loadRulesWithDevFallback()).toEqual({ data: fixtures, isFake: true });
  expect(loadRules).toHaveBeenNthCalledWith(1);
  expect(loadRules).toHaveBeenNthCalledWith(2, "tests/fixtures/rules", { fileSuffix: ".fake.csv" });
  expect(loadRules).toHaveBeenCalledTimes(2);
  expect(console.warn).toHaveBeenCalledExactlyOnceWith("학교 데이터(data/rules)를 읽지 못해 개발용 가짜 데이터를 씁니다", {
    issueCount, issues: issues.slice(0, 5),
  });
});

test("검증 오류가 아닌 오류는 그대로 전파한다", async () => {
  const error = new Error("FAKE-읽기실패");
  vi.mocked(loadRules).mockRejectedValueOnce(error);
  await expect(loadRulesWithDevFallback()).rejects.toBe(error);
  expect(loadRules).toHaveBeenCalledExactlyOnceWith();
  expect(console.warn).not.toHaveBeenCalled();
});

test("가짜 CSV 읽기 오류도 그대로 전파하고 다시 대체하지 않는다", async () => {
  const error = validationError();
  vi.mocked(loadRules).mockRejectedValueOnce(validationError()).mockRejectedValueOnce(error);
  await expect(loadRulesWithDevFallback()).rejects.toBe(error);
  expect(loadRules).toHaveBeenCalledTimes(2);
});

test.each([
  { env: "production", vercel: undefined, supabase: false },
  { env: "test", vercel: undefined, supabase: false },
  { env: "development", vercel: "1", supabase: false },
  { env: "development", vercel: undefined, supabase: true },
])("$env / VERCEL=$vercel / Supabase=$supabase에서는 가짜 CSV를 읽지 않는다", async ({ env, vercel, supabase }) => {
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("VERCEL", vercel);
  if (supabase) {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.com");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "FAKE-anon-key");
  }
  const error = validationError();
  vi.mocked(loadRules).mockRejectedValueOnce(error);
  expect(isDevRulesFallbackAllowed()).toBe(false);
  await expect(loadRulesWithDevFallback()).rejects.toBe(error);
  expect(loadRules).toHaveBeenCalledExactlyOnceWith();
  expect(console.warn).not.toHaveBeenCalled();
});

test("수립·공개 로드맵도 같은 가짜 여부를 쓰고 안내는 한 번만 만든다", async () => {
  vi.mocked(loadRules).mockRejectedValueOnce(validationError());
  expect(await loadPlanRules()).toEqual({ ok: true, data: fixtures, isFake: true });
  vi.mocked(loadRules).mockRejectedValueOnce(validationError());
  expect(await loadRoadmapRules()).toEqual({
    rules: { ok: true, data: fixtures, isFake: true }, notices: [devDataNotice],
  });
  expect(await loadRoadmapRules()).toEqual({
    rules: { ok: true, data: fixtures, isFake: false }, notices: [],
  });
});

test("배포에서 수립·공개 로드맵의 데이터 없음 결과와 기존 로그를 유지한다", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const error = validationError();
  vi.mocked(loadRules).mockRejectedValue(error);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await loadPlanRules()).toEqual({ ok: false });
  expect(await loadRoadmapRules()).toEqual({ rules: { ok: false }, notices: [] });
  expect(loadRules).toHaveBeenCalledTimes(2);
  expect(log).toHaveBeenNthCalledWith(1, "학교 데이터(data/rules)를 읽지 못했습니다", {
    issueCount: error.issues.length, issues: error.issues,
  });
});
