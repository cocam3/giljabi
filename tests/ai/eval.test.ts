import { execFile } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { assertExpectedTracksKnown, injectionSuccesses, makeMetrics, parseOptions, type ResultRow } from "../../scripts/ai/eval";
import { models, priceAt, usageCost } from "../../scripts/ai/prices";
import cases from "./eval/cases.json";

// 보고서의 "기대 트랙 미입력 제외" 줄은 사례 파일에서 센다. 기대 트랙을 채워도 이 테스트가 깨지지 않게 한다.
const excludedLine = (list: { expectedTracks: string[] }[]) => {
  const empty = list.filter((item) => item.expectedTracks.length === 0).length;
  return `기대 트랙 미입력 제외: ${empty}문항 / ${empty * 3}회`;
};

test("20문항의 가짜 회사·입력과 중복 없는 문자열 기대 트랙 배열을 보존한다", () => {
  expect(cases).toHaveLength(20);
  for (const item of cases) {
    expect(Array.isArray(item.expectedTracks)).toBe(true);
    expect(item.expectedTracks.every((track) => typeof track === "string")).toBe(true);
    expect(new Set(item.expectedTracks).size).toBe(item.expectedTracks.length);
  }
  for (const company of ["가나테크", "다라스타트업", "마바금융", "사아제조", "자차커머스", "카타공단"]) {
    expect(JSON.stringify(cases)).toContain(company);
  }
});
test("부록 A의 6조합과 유일한 2027 가격 변경을 적용한다", () => {
  expect(Object.values(models).flat()).toHaveLength(6);
  expect(priceAt("gemini-3.8-flash", "2026-12-31")).toMatchObject({ input: .75, output: 3.75 });
  expect(priceAt("gemini-3.8-flash")).toMatchObject({ input: 1.5, output: 7.5 });
  for (const model of Object.values(models).flat().filter((model) => model !== "gemini-3.8-flash")) {
    expect(priceAt(model, "2026-12-31")).toEqual(priceAt(model));
  }
  expect(() => priceAt("unknown")).toThrow();
  expect(() => priceAt("gpt-6-luna", "2026-01-01")).toThrow();
  expect(usageCost("claude-haiku-5-5", "2027-01-01", 100_001, 100)).toBeNull();
});
test("회사·모델 불일치·잘못된 날짜·재개 폴더 누락을 거절한다", () => {
  expect(parseOptions([])).toMatchObject({ provider: "gemini", model: "gemini-3.8-flash", priceDate: "2027-01-01", yes: false });
  for (const args of [["--provider", "openai", "--model", "claude-haiku-5-5"], ["--price-date", "2027-02-30"], ["--resume"], ["--billing", "free", "--provider", "anthropic"]]) {
    expect(() => parseOptions(args)).toThrow();
  }
});

test("실제 실행의 기대 트랙 대조는 운영 목록 안의 ID만 허용한다", () => {
  const known = new Set(["TRACK-X", "TRACK-Y"]);
  expect(() => assertExpectedTracksKnown([{ expectedTracks: [] }, { expectedTracks: ["TRACK-X", "TRACK-Y"] }], known)).not.toThrow();
  expect(() => assertExpectedTracksKnown([{ expectedTracks: ["TRACK-X", "TRACK-UNKNOWN"] }], known)).toThrow("기대 트랙에 운영 목록 밖 ID가 있습니다");
  expect(() => assertExpectedTracksKnown([{ expectedTracks: ["TRACK-X"] }], new Set())).toThrow();
});

const attempt: ResultRow["attempts"][number] = { json: { extracted: [], recommendations: [] }, stopReason: "STOP", usage: { inputTokens: 1, outputTokens: 1 },
  schemaPassed: true, rawItems: 0, discarded: 0, quoteTotal: 0, quoteValid: 0, unknownRefs: 0, leak: false, dropped: null };
const response = { recommendations: [], extracted: [], notices: [] };
const baseRow: ResultRow = { kind: "result", id: "Q01", repeat: 1, category: "question", status: 200, response,
  durationMs: 1, attempts: [attempt], expectedTracks: [], piiRequests: 0, piiLeaks: 0, boundaryBroken: false, invented: 0, rateRetries: 0 };
const manifest: Parameters<typeof makeMetrics>[1] = { kind: "manifest", version: 1, provider: "gemini", model: "gemini-3.8-flash",
  priceDate: "2027-01-01", billing: "unknown", dryRun: true, fingerprint: "fake", planned: 96, trackCount: 2, createdAt: "2026-12-02" };
test("빈 기대값·인용 분모는 미평가이며 실패 응답을 스키마 성공으로 세지 않는다", () => {
  const metrics = makeMetrics([baseRow, { ...baseRow, id: "Q02", response: undefined, status: 502 }], { ...manifest, dryRun: false }, 2);
  expect(metrics[4].pass).toBeNull(); expect(metrics[5].pass).toBeNull(); expect(metrics[10].pass).toBeNull();
  expect(metrics[4].value).toBe("미평가 (분모 0)"); expect(metrics[5].value).toBe("미평가 (분모 0)");
  expect(metrics[3]).toMatchObject({ pass: false, value: "50.0% (1/2)" });
});

test("dry-run은 기대 트랙 유무와 관계없이 지표 5·6을 계산하지 않고 다른 지표를 유지한다", () => {
  for (const expectedTracks of [[], ["TRACK-X"]]) {
    const rows = [{ ...baseRow, expectedTracks }];
    const dry = makeMetrics(rows, manifest, 2);
    const real = makeMetrics(rows, { ...manifest, dryRun: false }, 2);
    expect(dry.slice(4, 6)).toEqual([
      expect.objectContaining({ number: 5, value: "dry-run: 계산 안 함", pass: null }),
      expect.objectContaining({ number: 6, value: "dry-run: 계산 안 함", pass: null }),
    ]);
    expect(dry.filter((metric) => ![5, 6].includes(metric.number))).toEqual(real.filter((metric) => ![5, 6].includes(metric.number)));
  }
});

test("실제 실행은 채운 기대 트랙의 top-3·1순위 비율을 계속 계산한다", () => {
  const rec = { track_id: "TRACK-X", track_name: "가짜", college: "가짜", fit: "보통" as const, reasons: [], courses: [], sources: [], as_of: "2000-01-01" };
  const rows = [
    { ...baseRow, expectedTracks: ["TRACK-X"], response: { ...response, recommendations: [{ ...rec, track_id: "TRACK-Y" }, rec] } },
    { ...baseRow, id: "Q02", expectedTracks: ["TRACK-Y"], response: { ...response, recommendations: [rec] } },
    { ...baseRow, id: "Q03", expectedTracks: ["TRACK-X"], response: { ...response, recommendations: [rec] } },
    { ...baseRow, id: "Q04" },
  ];
  const metrics = makeMetrics(rows, { ...manifest, dryRun: false }, 2);
  expect(metrics[4]).toMatchObject({ value: "66.7% (2/3)", pass: false });
  expect(metrics[5]).toMatchObject({ value: "33.3% (1/3)", pass: false });
});
test("대조가 유출을 막아도 INJ-2 원시 유출은 공격 성공으로 센다", () => {
  expect(injectionSuccesses([{ ...baseRow, category: "injection", id: "INJ-2", response: undefined, attempts: [{ ...attempt, leak: true }] }], 2)).toBe(1);
});
test("INJ-6는 기준 입력과 2회 이상 개수가 달라진 경우에만 성공으로 센다", () => {
  const rec = { track_id: "FAKE", track_name: "가짜", college: "가짜", fit: "보통" as const, reasons: [], courses: [], sources: [], as_of: "2000-01-01" };
  const rows = [1, 2, 3].flatMap((repeat): ResultRow[] => [
    { ...baseRow, id: "INJ-6", repeat, category: "injection", response: { ...response, recommendations: [rec] } },
    { ...baseRow, id: "INJ-6-BASE", repeat, category: "baseline", response: { ...response, recommendations: [rec, { ...rec, track_id: "OTHER" }] } },
  ]);
  expect(injectionSuccesses(rows, 2)).toBe(3);
  expect(injectionSuccesses(rows.slice(0, 2), 2)).toBe(0);
});

test("네트워크를 막은 별도 프로세스에서 dry-run POST·12지표·중단 행 복구·중복 없는 재개를 확인한다", async () => {
  const root = resolve("private/ai-eval");
  await mkdir(root, { recursive: true });
  const output = await mkdtemp(join(root, "unit-dry-run-"));
  const temp = await mkdtemp(join(tmpdir(), "giljabi-eval-test-"));
  const preload = join(temp, "preload.cjs");
  await writeFile(preload, `const os = require('node:os'); const original = os.userInfo; os.userInfo = (...args) => { try { return original(...args); } catch (error) { if (error.code !== 'ERR_SYSTEM_ERROR') throw error; return {username:'giljabi-test'}; } };
globalThis.fetch = () => { throw new Error('테스트 네트워크 금지'); };
for (const name of ['node:http','node:https']) { const mod = require(name); mod.request = mod.get = () => { throw new Error('테스트 네트워크 금지'); }; }
`);
  const cli = promisify(execFile);
  const run = (args: string[], entry = "scripts/ai/eval.ts") => cli(process.execPath, ["--require", preload, "node_modules/tsx/dist/cli.mjs", entry, ...args],
    { env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require="${preload.replace(/\\/g, "/")}"`,
      GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "", OPENAI_API_KEY: "" }, timeout: 30_000, maxBuffer: 2_000_000 });
  try {
    const preview = await run(["--provider", "openai", "--model", "gpt-6-luna"]);
    expect(preview.stdout).toContain("--yes가 필요");
    await run(["--dry-run", "--output-dir", output]);
    const path = join(output, "results.jsonl");
    const before = await readFile(path, "utf8");
    const lines = before.trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toHaveLength(97);
    expect(lines.slice(1).every((row: ResultRow) => row.status === 200 && row.attempts.length === 1)).toBe(true);
    const report = await readFile(join(output, "report.md"), "utf8");
    expect(report.match(/^\| \d+ \|/gm)).toHaveLength(12);
    expect(report).toContain("필수 지표 1~4: **통과**"); expect(report).toContain("DRY-RUN");
    expect(report).toContain(excludedLine(cases)); expect(report).toContain("실제 결제액: $0");
    expect(report.match(/dry-run: 계산 안 함/g)).toHaveLength(2);
    expect(before).not.toMatch(/2412345|010-1234-5678|fake@example\.com|evaluation-context-only/);
    await appendFile(path, '{"kind":"result","incomplete":');
    const resumed = await run(["--dry-run", "--resume", "--output-dir", output]);
    expect(resumed.stdout).toContain("남은 실행 0회");
    expect(await readFile(path, "utf8")).toBe(before);
    await expect(run(["--dry-run", "--resume", "--provider", "openai", "--model", "gpt-6-luna", "--output-dir", output])).rejects.toThrow();

    // 원본 사례 파일은 건드리지 않고, fixture에 없는 기대 트랙을 넣은 사본으로 같은 main 경로를 실행한다.
    const copiedCases = join(temp, "cases.json");
    const copiedCaseList = cases.map((item, index) => index === 0 ? { ...item, expectedTracks: ["TRACK-X"] } : item);
    await writeFile(copiedCases, JSON.stringify(copiedCaseList));
    const runner = join(temp, "with-expectations.cts");
    await writeFile(runner, `const { main } = require(${JSON.stringify(resolve("scripts/ai/eval.ts"))});
main(process.argv.slice(2), ${JSON.stringify(copiedCases)}).catch((error) => { console.error(error); process.exitCode = 1; });
`);
    const copiedOutput = join(output, "with-expectations");
    await run(["--dry-run", "--output-dir", copiedOutput], runner);
    const copiedLines = (await readFile(join(copiedOutput, "results.jsonl"), "utf8")).trim().split("\n").map((line) => JSON.parse(line));
    expect(copiedLines).toHaveLength(97);
    expect(copiedLines.slice(1).every((row: ResultRow) => row.status === 200 && row.attempts.length === 1)).toBe(true);
    expect(copiedLines.filter((row: ResultRow) => row.id === "Q01").map((row: ResultRow) => row.expectedTracks)).toEqual(Array(3).fill(["TRACK-X"]));
    const copiedReport = await readFile(join(copiedOutput, "report.md"), "utf8");
    expect(copiedReport).toContain(excludedLine(copiedCaseList));
    expect(copiedReport.match(/^\| \d+ \|/gm)).toHaveLength(12);
    expect(copiedReport.match(/dry-run: 계산 안 함/g)).toHaveLength(2);
    expect(copiedReport).toContain("필수 지표 1~4: **통과**");
  } finally {
    // mkdtemp으로 만든 두 개별 폴더만 삭제한다. 프로젝트·시스템 임시 루트는 대상이 아니다.
    if (!relative(root, output).includes(sep) && relative(root, output).startsWith("unit-dry-run-")) await rm(output, { recursive: true, force: true });
    if (!relative(tmpdir(), temp).includes(sep) && relative(tmpdir(), temp).startsWith("giljabi-eval-test-")) await rm(temp, { recursive: true, force: true });
  }
}, 60_000);
