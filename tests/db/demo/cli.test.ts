import { beforeEach, describe, expect, test, vi } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { loadRules, RulesValidationError } from "@/lib/data/loadRules";
import { main, parseOptions, runGenerate } from "../../../scripts/demo/generate";

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...await importOriginal<typeof import("node:fs/promises")>(), mkdir: vi.fn(), writeFile: vi.fn(),
}));
vi.mock("@/lib/data/loadRules", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/data/loadRules")>(), loadRules: vi.fn(),
}));
const actual = await vi.importActual<typeof import("@/lib/data/loadRules")>("@/lib/data/loadRules");
const fixtures = await actual.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadRules).mockReset().mockResolvedValue(structuredClone(fixtures));
});

describe("예시 생성 CLI", () => {
  test.each([[], ["--fixtures"], ["--seed", "1.5"], ["--seed"], ["--seed", "1", "--dir", "data/rules"], ["--seed", "1", "--seed", "2"]].map((args) => ({ args })))("잘못된 옵션 $args", ({ args }) => {
    expect(() => parseOptions(args)).toThrow();
  });
  test("정수 시드와 명시적 fixtures 옵션", () => {
    expect(parseOptions(["--seed", "-3", "--fixtures"])).toEqual({ seed: -3, fixtures: true });
  });
  test("fixtures 경로·고정 시각·동일 파일 출력·private/demo 경로", async () => {
    const args = ["--seed", "20261215", "--fixtures"];
    const first = await runGenerate(args);
    expect(loadRules).toHaveBeenCalledWith("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
    const writes = structuredClone(vi.mocked(writeFile).mock.calls);
    vi.mocked(writeFile).mockClear();
    const second = await runGenerate(args);
    expect(first).toEqual(second);
    expect(vi.mocked(writeFile).mock.calls).toEqual(writes);
    expect(mkdir).toHaveBeenCalledWith("private/demo", { recursive: true });
    expect(writes).toHaveLength(2);
    for (const [path] of writes) expect(String(path).replaceAll("\\", "/")).toMatch(/^private\/demo\//);
    expect(first.data.scenarios["second-year-undecided"].roadmap.createdAt).toBe("2026-12-15T00:00:00.000Z");
    expect(first.summary).toContain("FAKE-T01 + FAKE-T02");
    expect(first.summary).toContain("평균 계획 학점");
  });
  test.each(["validation", "empty"])("학교 데이터 없음(%s)은 디렉터리·파일을 만들지 않는다", async (reason) => {
    if (reason === "validation") vi.mocked(loadRules).mockRejectedValue(new RulesValidationError([]));
    else vi.mocked(loadRules).mockResolvedValue({ ...fixtures, tracks: [] });
    await expect(runGenerate(["--seed", "1"])).rejects.toThrow("학교 데이터가 없어요");
    expect(loadRules).toHaveBeenCalledExactlyOnceWith();
    expect(mkdir).not.toHaveBeenCalled();
    expect(writeFile).not.toHaveBeenCalled();
  });
  test("오류 종료 코드 1과 메시지", async () => {
    const previousCode = process.exitCode;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      vi.mocked(loadRules).mockRejectedValue(new RulesValidationError([]));
      await main(["--seed", "1"]);
      expect(process.exitCode).toBe(1);
      expect(log).toHaveBeenCalledWith("학교 데이터가 없어요");
      expect(writeFile).not.toHaveBeenCalled();
    } finally {
      process.exitCode = previousCode;
      log.mockRestore();
    }
  });
});
