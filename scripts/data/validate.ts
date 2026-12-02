import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import Papa from "papaparse";
import { parseCsv, type CsvRow } from "../../lib/data/parseCsv";
import { courseSchema, trackSchema, type RuleFileName } from "../../lib/data/schemas";

const COURSE_FILE = "courses.csv" as const;
const TRACK_FILE = "tracks.csv" as const;
interface ValidationIssue { file: string; line: number; column: string; message: string }
interface Options { dir: string; compare: string }

export function parseOptions(args: string[]): Options {
  let dir = "private/data-draft";
  let compare = "data/rules";
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--dir") dir = args[++index] ?? dir;
    else if (args[index] === "--compare") compare = args[++index] ?? compare;
  }
  return { dir, compare };
}

async function readCsv(path: string, file: RuleFileName, issues: ValidationIssue[]) {
  let input: string;
  try { input = await readFile(path, "utf8"); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
  const parsed = parseCsv(file, input);
  issues.push(...parsed.issues.map(({ file: issueFile, line, column, message }) => ({ file: issueFile, line, column, message })));
  return parsed;
}

function markdownTable(headers: string[], rows: string[][]): string {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map((value) => value.replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ")} |`),
  ].join("\n");
}
function courseKey(row: Record<string, string>) { return `${row.track_id}\u0000${row.course_code}`; }
function dataRows(rows: CsvRow[]) { return rows.map((row) => row.data); }

export async function validateDraft(options: Options): Promise<{ markdown: string; errors: number; warnings: number }> {
  const issues: ValidationIssue[] = [];
  const dataFiles = new Set(await readdir(options.dir).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }));
  const tracks = dataFiles.has(TRACK_FILE) ? await readCsv(join(options.dir, TRACK_FILE), TRACK_FILE, issues) : undefined;
  const courses = dataFiles.has(COURSE_FILE) ? await readCsv(join(options.dir, COURSE_FILE), COURSE_FILE, issues) : undefined;
  const validTracks = new Set<string>();
  const validCourses: Array<{ row: Record<string, string>; line: number }> = [];
  const sourceMissing: string[][] = [];
  const duplicates: string[][] = [];
  const duplicateKeys = new Set<string>();
  const crossTrack = new Map<string, { course_name: string; credits: string; track_id: string; line: number }>();
  const totals = new Map<string, number>();
  const categoryTotals = new Map<string, number>();

  for (const row of tracks?.rows ?? []) {
    if (!row.data.source || !row.data.as_of) sourceMissing.push([TRACK_FILE, String(row.line), row.data.track_id, row.data.source ? "as_of" : "source, as_of"]);
    const result = trackSchema.safeParse(row.data);
    if (!result.success) for (const detail of result.error.issues) issues.push({ file: TRACK_FILE, line: row.line, column: String(detail.path[0] ?? ""), message: detail.message });
    else validTracks.add(result.data.track_id);
  }
  for (const row of courses?.rows ?? []) {
    if (!row.data.source || !row.data.as_of) sourceMissing.push([COURSE_FILE, String(row.line), row.data.track_id, row.data.source ? "as_of" : "source, as_of"]);
    const result = courseSchema.safeParse(row.data);
    if (!result.success) for (const detail of result.error.issues) issues.push({ file: COURSE_FILE, line: row.line, column: String(detail.path[0] ?? ""), message: detail.message });
    else validCourses.push({ row: row.data, line: row.line });
  }
  if (tracks?.validHeader) {
    for (const { row, line } of validCourses) {
      if (!validTracks.has(row.track_id)) issues.push({ file: COURSE_FILE, line, column: "track_id", message: "tracks.csv에 없는 track_id입니다" });
    }
  }
  for (const { row, line } of validCourses) {
    const key = courseKey(row);
    if (duplicateKeys.has(key)) issues.push({ file: COURSE_FILE, line, column: "course_code", message: `같은 track_id 안에 중복 코드 ${row.course_code}` });
    duplicateKeys.add(key);
    const previous = crossTrack.get(row.course_code);
    if (previous && previous.track_id !== row.track_id && (previous.course_name !== row.course_name || previous.credits !== row.credits)) {
      duplicates.push([row.course_code, previous.track_id, `${previous.course_name} (${previous.credits})`, row.track_id, `${row.course_name} (${row.credits})`]);
    } else if (!previous) crossTrack.set(row.course_code, { course_name: row.course_name, credits: row.credits, track_id: row.track_id, line });
    const amount = Number(row.credits);
    const totalKey = row.track_id;
    const categoryKey = `${row.track_id}\u0000${row.category}`;
    totals.set(totalKey, (totals.get(totalKey) ?? 0) + amount);
    categoryTotals.set(categoryKey, (categoryTotals.get(categoryKey) ?? 0) + amount);
  }

  const added: string[][] = [];
  const removed: string[][] = [];
  const changed: string[][] = [];
  const oldPath = join(options.compare, COURSE_FILE);
  let oldRows: Record<string, string>[] | undefined;
  try {
    const previous = await readCsv(oldPath, COURSE_FILE, issues);
    oldRows = previous ? dataRows(previous.rows) : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (oldRows?.length) {
    const old = new Map(oldRows.map((row) => [courseKey(row), row]));
    const current = new Map(validCourses.map(({ row }) => [courseKey(row), row]));
    for (const [key, row] of current) {
      const prior = old.get(key);
      if (!prior) added.push([row.track_id, row.course_code, row.course_name]);
      else {
        const fields = ["course_name", "credits", "category", "year", "semester"] as const;
        const diffs = fields.filter((field) => row[field] !== prior[field])
          .map((field) => `${field}: ${prior[field]} → ${row[field]}`).join("; ");
        if (diffs) changed.push([row.track_id, row.course_code, diffs]);
      }
    }
    for (const [key, row] of old) if (!current.has(key)) removed.push([row.track_id, row.course_code, row.course_name]);
  }

  let todoRows: Record<string, string>[] = [];
  if (dataFiles.has("manual-todo.csv")) {
    const todoPath = join(options.dir, "manual-todo.csv");
    const text = await readFile(todoPath, "utf8");
    todoRows = Papa.parse<Record<string, string>>(text, { header: true, comments: "#", skipEmptyLines: true }).data;
  }
  const todoCounts = new Map<string, number>();
  for (const row of todoRows) if (row.kind) todoCounts.set(row.kind, (todoCounts.get(row.kind) ?? 0) + 1);

  const issueRows = issues.map((issue) => [issue.file, String(issue.line), issue.column, issue.message]);
  const missingByFile = new Map<string, number>();
  for (const [file] of sourceMissing) missingByFile.set(file, (missingByFile.get(file) ?? 0) + 1);
  const missingCountRows = [...missingByFile].map(([file, count]) => [file, String(count)]);
  const categoryRows = [...categoryTotals].map(([key, value]) => [...key.split("\u0000"), String(value)]);
  const totalRows = [...totals].map(([trackId, value]) => [trackId, String(value)]);
  const compareRows = (rows: string[][]) => rows.length ? rows : [["—", "—", "—"]];
  const markdown = [
    "# 데이터 검증 보고서", "",
    `- 초안 폴더: ${options.dir}`, `- 비교 폴더: ${options.compare}`,
    `- 오류 ${issues.length}건 · 경고 ${duplicates.length}건`, "",
    "## 1. 스키마 검사", markdownTable(["파일", "줄", "열", "문제"], issueRows.length ? issueRows : [["없음", "—", "—", "—"]]), "",
    "## 2. source·as_of 누락", "### 파일별 누락 행 수", markdownTable(["파일", "누락 행 수"], missingCountRows.length ? missingCountRows : [["없음", "0"]]), "",
    "### 줄 번호와 누락 열", markdownTable(["파일", "줄", "track_id", "누락 열"], sourceMissing.length ? sourceMissing : [["없음", "—", "—", "—"]]), "",
    "## 3. 중복 과목", markdownTable(["course_code", "첫 트랙", "첫 이름·학점", "다른 트랙", "다른 이름·학점"], duplicates.length ? duplicates : [["없음", "—", "—", "—", "—"]]), "",
    "## 4. 학점 합계", "### 트랙 × 이수구분", markdownTable(["track_id", "category", "credits"], categoryRows.length ? categoryRows : [["없음", "—", "0"]]), "",
    "### 트랙별 총합", markdownTable(["track_id", "총 학점"], totalRows.length ? totalRows : [["없음", "0"]]), "",
    "## 5. 이전 데이터 대비 과목 변화",
    oldRows === undefined || oldRows.length === 0 ? "이전 데이터 없음" : [
      "### 추가", markdownTable(["track_id", "course_code", "course_name"], compareRows(added)), "",
      "### 삭제", markdownTable(["track_id", "course_code", "course_name"], compareRows(removed)), "",
      "### 변경", markdownTable(["track_id", "course_code", "변경 내용"], compareRows(changed)),
    ].join("\n"), "",
    "## 6. 사람 확인 목록", markdownTable(["kind", "개수"], [...todoCounts].map(([kind, count]) => [kind, String(count)]).length ? [...todoCounts].map(([kind, count]) => [kind, String(count)]) : [["없음", "0"]]), "",
  ].join("\n");
  return { markdown, errors: issues.length, warnings: duplicates.length };
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const result = await validateDraft(options);
  await writeFile(join(options.dir, "validation-report.md"), result.markdown, "utf8");
  console.log(`오류 ${result.errors}건 · 경고 ${result.warnings}건`);
  if (result.errors) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]).endsWith(resolve("scripts/data/validate.ts"))) {
  main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
}
