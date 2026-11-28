import * as cheerio from "cheerio";
import Papa from "papaparse";
import type { Element } from "domhandler";
import { categoryMap } from "./category-map";

export type TodoKind = "image" | "pdf" | "hwp" | "iframe" | "no_table" | "unknown_category" | "bad_row"
  | "blocked_robots" | "blocked_domain" | "fetch_failed";
export interface ManualTodo { track_id: string; url: string; kind: TodoKind; detail: string }
export interface ParsedCourse {
  track_id: string; year: string; semester: string; category: string;
  course_code: string; course_name: string; credits: string; source: string; as_of: string;
}
export interface ParseResult { courses: ParsedCourse[]; manualTodo: ManualTodo[]; rawTables: string }

const COURSE_HEADERS = ["학년", "학기", "교과구분", "교과목코드", "교과목", "학점"] as const;

export function inspectPage(html: string, options: { trackId: string; url: string }): ManualTodo[] {
  const $ = cheerio.load(html);
  const body = $("main").length ? $("main") : $("body");
  const todos: ManualTodo[] = [];
  body.find("img").each((_, element) => { todos.push({ track_id: options.trackId, url: options.url,
    kind: "image", detail: $(element).attr("src") ?? "이미지 src 없음" }); });
  body.find("a[href]").each((_, element) => {
    const href = $(element).attr("href") ?? "";
    const path = href.split(/[?#]/)[0].toLowerCase();
    const kind = path.endsWith(".pdf") ? "pdf" : path.endsWith(".hwp") ? "hwp" : undefined;
    if (kind) todos.push({ track_id: options.trackId, url: options.url, kind, detail: href });
  });
  body.find("iframe").each((_, element) => { todos.push({ track_id: options.trackId, url: options.url,
    kind: "iframe", detail: $(element).attr("src") ?? "iframe src 없음" }); });
  if (!body.find("table").length) todos.push({ track_id: options.trackId, url: options.url,
    kind: "no_table", detail: "본문에 표가 없습니다" });
  return todos;
}

function expandTable(html: string): string[][] {
  const $ = cheerio.load(`<table>${html}</table>`);
  const grid: string[][] = [];
  $("tr").each((rowIndex, row) => {
    grid[rowIndex] ??= [];
    let columnIndex = 0;
    $(row).children("th,td").each((_, cell) => {
      while (grid[rowIndex][columnIndex] !== undefined) columnIndex++;
      const $cell = $(cell as Element);
      const value = $cell.text().replace(/\s+/g, " ").trim();
      const rowspan = Math.max(1, Number($cell.attr("rowspan")) || 1);
      const colspan = Math.max(1, Number($cell.attr("colspan")) || 1);
      for (let r = 0; r < rowspan; r++) {
        grid[rowIndex + r] ??= [];
        for (let c = 0; c < colspan; c++) grid[rowIndex + r][columnIndex + c] = value;
      }
      columnIndex += colspan;
    });
  });
  return grid;
}

function csv(rows: string[][]): string {
  return Papa.unparse(rows, { newline: "\n" });
}

export function parseCurriculum(html: string, options: {
  trackId: string; url: string; asOf: string;
}): ParseResult {
  const $ = cheerio.load(html);
  const todos = inspectPage(html, options);
  const body = $("main").length ? $("main") : $("body");

  const tables = body.find("table").toArray();
  const headerRows = tables.map((table) => expandTable($(table).html() ?? ""));
  const matching = headerRows.find((grid) => grid.some((row) => COURSE_HEADERS.every((header) => row.includes(header))));
  const courses: ParsedCourse[] = [];
  if (matching) {
    const headerIndex = matching.findIndex((row) => COURSE_HEADERS.every((header) => row.includes(header)));
    const headers = matching[headerIndex];
    const indexes = Object.fromEntries(COURSE_HEADERS.map((header) => [header, headers.indexOf(header)])) as Record<typeof COURSE_HEADERS[number], number>;
    for (const row of matching.slice(headerIndex + 1)) {
      if (!row.some(Boolean)) continue;
      const value = (header: typeof COURSE_HEADERS[number]) => row[indexes[header]]?.trim() ?? "";
      const categoryLabel = value("교과구분");
      const category = categoryMap[categoryLabel];
      const year = value("학년");
      const semester = value("학기");
      const courseCode = value("교과목코드");
      const courseName = value("교과목");
      const credits = value("학점");
      if (!category) {
        todos.push({ track_id: options.trackId, url: options.url, kind: "unknown_category", detail: `교과구분=${categoryLabel || "(빈 값)"}; 교과목코드=${courseCode}` });
        continue;
      }
      if (!year || !semester || !courseCode || !courseName || !/^\d+(?:\.\d+)?$/.test(credits)) {
        todos.push({ track_id: options.trackId, url: options.url, kind: "bad_row", detail: `학년=${year}; 학기=${semester}; 교과목코드=${courseCode}; 교과목=${courseName}; 학점=${credits}` });
        continue;
      }
      courses.push({ track_id: options.trackId, year, semester, category, course_code: courseCode,
        course_name: courseName, credits, source: options.url, as_of: options.asOf });
    }
  }
  const rawTables = tables.map((table) => csv(expandTable($(table).html() ?? ""))).join("\n\n");
  return { courses, manualTodo: todos, rawTables };
}

export function flattenHtmlTable(html: string): string {
  const $ = cheerio.load(html);
  return $("table").toArray().map((table) => csv(expandTable($(table).html() ?? ""))).join("\n\n");
}
