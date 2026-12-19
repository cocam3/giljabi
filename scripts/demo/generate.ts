import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadRules, RulesValidationError } from "../../lib/data/loadRules";
import { generateDemoData, regularTerms, type DemoData } from "../../lib/db/demo/generate";

export function parseOptions(args: string[]): { seed: number; fixtures: boolean } {
  let seed: number | undefined;
  let fixtures = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--fixtures") fixtures = true;
    else if (arg === "--seed" && seed === undefined) {
      const value = args[++index];
      if (!value || !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error("--seed에 정수를 넣어 주세요");
      seed = Number(value);
    } else throw new Error(`알 수 없거나 중복된 옵션이에요: ${arg}`);
  }
  if (seed === undefined) throw new Error("--seed 정수 옵션이 필요해요");
  return { seed, fixtures };
}

export function summarizeDemoData(data: DemoData): string {
  const combinations = new Map<string, number>();
  for (const { roadmap } of data.publicRoadmaps) {
    const key = [roadmap.track1Id, roadmap.track2Id].filter((id) => id !== null).sort().join(" + ");
    combinations.set(key, (combinations.get(key) ?? 0) + 1);
  }
  const roadmaps = [...Object.values(data.scenarios).map(({ roadmap }) => roadmap), ...data.publicRoadmaps.map(({ roadmap }) => roadmap)];
  return [
    "# 예시 데이터 요약", "", "학교 규정·졸업요건 달성률이 아닌 생성 결과입니다.", "",
    `시나리오 ${Object.keys(data.scenarios).length}개 · 공개 로드맵 ${data.publicRoadmaps.length}개`, "",
    "| 트랙 조합 | 공개 개수 |", "| --- | ---: |",
    ...[...combinations].map(([key, count]) => `| ${key} | ${count} |`), "",
    "전체 로드맵의 학기별 평균 계획 학점(이수 포함)", "",
    "| 학기 | 평균 학점 |", "| --- | ---: |",
    ...regularTerms.map((term) => {
      const total = roadmaps.reduce((sum, roadmap) => sum + roadmap.items.reduce((credits, item) =>
        credits + (item.kind === "course" && item.term === term ? item.credits : 0), 0), 0);
      return `| ${term} | ${(total / roadmaps.length).toFixed(2)} |`;
    }), "",
  ].join("\n");
}

// 검증까지 끝낸 후에만 출력 디렉터리를 만든다. 출력 경로는 인자로 바꿀 수 없다.
export async function runGenerate(args: string[]): Promise<{ data: DemoData; summary: string }> {
  const { seed, fixtures } = parseOptions(args);
  let rules;
  try {
    rules = await (fixtures ? loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" }) : loadRules());
  } catch (error) {
    if (error instanceof RulesValidationError) throw new Error("학교 데이터가 없어요", { cause: error });
    throw error;
  }
  const data = generateDemoData(rules, { seed, now: new Date("2026-12-15T00:00:00.000Z") });
  const summary = summarizeDemoData(data);
  const dir = "private/demo";
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "demo-data.json"), `${JSON.stringify(data, null, 2)}\n`, "utf8");
  await writeFile(join(dir, "summary.md"), summary, "utf8");
  return { data, summary };
}

export async function main(args = process.argv.slice(2)): Promise<void> {
  try {
    const { data } = await runGenerate(args);
    console.log(`예시 데이터 생성 완료: 시나리오 ${Object.keys(data.scenarios).length}개 · 공개 ${data.publicRoadmaps.length}개 → private/demo/`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]).endsWith(resolve("scripts/demo/generate.ts"))) void main();
