import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { TextDecoder } from "node:util";
import Papa from "papaparse";
import { flattenHtmlTable, inspectPage, parseCurriculum, type ManualTodo, type ParsedCourse } from "./parse";

export const MIN_REQUEST_INTERVAL_MS = 3_000;
const RETRY_DELAY_MS = 10_000;
const REQUEST_TIMEOUT_MS = 20_000;
const USER_AGENT = "giljabi-student-project (HSU e-Advisor contest data collection)";
const DEFAULT_TARGETS = "scripts/data/targets.csv";
const DEFAULT_PRIVATE = "private";

export interface Target {
  track_id: string; name: string; college: string; day_night: string; status: string;
  curriculum_url: string; requirements_url: string; note: string;
}
export interface FetchResponse { ok: boolean; status: number; headers: Headers; arrayBuffer(): Promise<ArrayBuffer> }
export type FetchFunction = (url: string, init?: RequestInit) => Promise<FetchResponse>;
export type WaitFunction = (milliseconds: number) => Promise<void>;
interface CacheEntry { url: string; filename: string; received_at: string }
interface CacheIndex { pages: CacheEntry[] }

function parseArgs(args: string[]) {
  return { offline: args.includes("--offline"), refresh: args.includes("--refresh") };
}

export function parseTargets(input: string): Target[] {
  return Papa.parse<Target>(input.replace(/^\uFEFF/, ""), { header: true, comments: "#", skipEmptyLines: true,
    transformHeader: (value) => value.trim(), transform: (value) => value.trim() }).data
    .filter((row) => row.track_id || row.curriculum_url || row.requirements_url);
}

function allowedUrl(raw: string): URL | undefined {
  try {
    const url = new URL(raw);
    return ["https:", "http:"].includes(url.protocol)
      && (url.hostname === "hansung.ac.kr" || url.hostname.endsWith(".hansung.ac.kr")) ? url : undefined;
  } catch { return undefined; }
}

export function parseRobotsDisallows(text: string): string[] {
  const groups: Array<{ agents: string[]; disallows: string[] }> = [];
  let current: { agents: string[]; disallows: string[] } | undefined;
  let sawDirective = false;
  for (const line of text.split(/\r?\n/)) {
    const value = line.split("#", 1)[0].trim();
    const match = /^([^:]+):\s*(.*)$/.exec(value);
    if (!match) continue;
    const key = match[1].trim().toLowerCase();
    if (key === "user-agent") {
      if (!current || sawDirective) { current = { agents: [], disallows: [] }; groups.push(current); sawDirective = false; }
      current.agents.push(match[2].trim().toLowerCase());
    } else if (key === "disallow" && current) {
      sawDirective = true;
      if (match[2].trim()) current.disallows.push(match[2].trim());
    } else if (current) sawDirective = true;
  }
  return groups.filter((group) => group.agents.includes("*")).flatMap((group) => group.disallows);
}

function blockedByRobots(url: URL, disallows: string[]): boolean {
  return disallows.some((path) => url.pathname.startsWith(path));
}

async function decodeResponse(response: FetchResponse): Promise<string> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") ?? "";
  const preliminary = new TextDecoder("utf-8").decode(bytes);
  const metaCharset = /<meta[^>]+charset\s*=\s*["']?([^"'\s/>;]+)/i.exec(preliminary)?.[1];
  const charset = /charset\s*=\s*["']?([^"';\s]+)/i.exec(contentType)?.[1] ?? metaCharset ?? "utf-8";
  try { return new TextDecoder(charset).decode(bytes); }
  catch { return new TextDecoder("utf-8").decode(bytes); }
}

function makeCsv<T extends object>(headers: string[], rows: T[]): string {
  return Papa.unparse({ fields: headers, data: rows.map((row) => headers.map((header) => (row as Record<string, string>)[header] ?? "")) }, { newline: "\n" }) + "\n";
}

export async function fetchAndParse(options: {
  targets: Target[]; privateDir?: string; offline?: boolean; refresh?: boolean;
  fetchFn?: FetchFunction; waitFn?: WaitFunction; intervalMs?: number; now?: () => Date;
}): Promise<{ manualTodo: ManualTodo[]; requested: number; reused: number }> {
  const privateDir = resolve(options.privateDir ?? DEFAULT_PRIVATE);
  const fetchFn = options.fetchFn ?? ((url, init) => fetch(url, init) as unknown as Promise<FetchResponse>);
  const waitFn = options.waitFn ?? ((milliseconds) => new Promise((done) => setTimeout(done, milliseconds)));
  const intervalMs = options.intervalMs ?? MIN_REQUEST_INTERVAL_MS;
  if (intervalMs < MIN_REQUEST_INTERVAL_MS) throw new Error(`요청 간격은 ${MIN_REQUEST_INTERVAL_MS}ms 이상이어야 합니다.`);
  const now = options.now ?? (() => new Date());
  const pagesDir = join(privateDir, "cache", "pages");
  const indexPath = join(privateDir, "cache", "index.json");
  await mkdir(pagesDir, { recursive: true });
  let index: CacheIndex = { pages: [] };
  try { index = JSON.parse(await readFile(indexPath, "utf8")) as CacheIndex; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const cache = new Map(index.pages.map((entry) => [entry.url, entry]));
  const todo: ManualTodo[] = [];
  const pages = new Map<string, { html: string; date: string }>();
  let requested = 0;
  let reused = 0;
  let lastRequestAt = 0;

  const request = async (url: string, delayBefore = intervalMs): Promise<FetchResponse> => {
    if (lastRequestAt) await waitFn(delayBefore);
    const response = await fetchFn(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    lastRequestAt = Date.now();
    requested++;
    return response;
  };

  const robotsByOrigin = new Map<string, string[] | undefined>();
  const getRobotsDisallows = async (origin: string): Promise<string[] | undefined> => {
    if (robotsByOrigin.has(origin)) return robotsByOrigin.get(origin);
    const robotsUrl = `${origin}/robots.txt`;
    try {
      const robotsCache = cache.get(robotsUrl);
      if (robotsCache && !options.refresh) {
        const disallows = parseRobotsDisallows(await readFile(join(pagesDir, robotsCache.filename), "utf8"));
        robotsByOrigin.set(origin, disallows);
        return disallows;
      }
      let robots: FetchResponse | undefined;
      let failure: unknown;
      try {
        robots = await request(robotsUrl, 0);
        if (!robots.ok) throw new Error(`HTTP ${robots.status}`);
      } catch (error) {
        failure = error;
        await waitFn(RETRY_DELAY_MS);
        try {
          robots = await request(robotsUrl);
          if (!robots.ok) throw new Error(`HTTP ${robots.status}`);
        } catch (retryError) { failure = retryError; }
      }
      if (!robots?.ok) {
        const reason = failure instanceof Error ? failure.message : String(failure);
        console.error(`robots.txt 조회 실패 (${robotsUrl}): ${reason}`);
        robotsByOrigin.set(origin, undefined);
        return undefined;
      }
      const robotsText = await decodeResponse(robots);
      const disallows = parseRobotsDisallows(robotsText);
      const receivedAt = now().toISOString();
      const filename = `${createHash("sha256").update(robotsUrl).digest("hex")}.txt`;
      await writeFile(join(pagesDir, filename), robotsText, "utf8");
      cache.set(robotsUrl, { url: robotsUrl, filename, received_at: receivedAt });
      robotsByOrigin.set(origin, disallows);
      return disallows;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`robots.txt 처리 실패 (${robotsUrl}): ${reason}`);
      robotsByOrigin.set(origin, undefined);
      return undefined;
    }
  };

  const urls = options.targets.flatMap((target) => [
    { target, url: target.curriculum_url, kind: "curriculum" as const },
    { target, url: target.requirements_url, kind: "requirements" as const },
  ]).filter(({ url }) => Boolean(url));

  for (const item of urls) {
    const parsedUrl = allowedUrl(item.url);
    if (!parsedUrl) {
      todo.push({ track_id: item.target.track_id, url: item.url, kind: "blocked_domain", detail: "https://hansung.ac.kr 및 하위 도메인만 허용" });
      continue;
    }
    const cached = cache.get(item.url);
    if (cached && !options.refresh) {
      const html = await readFile(join(pagesDir, cached.filename), "utf8");
      pages.set(`${item.target.track_id}:${item.kind}`, { html, date: cached.received_at.slice(0, 10) });
      reused++;
      continue;
    }
    if (options.offline) {
      todo.push({ track_id: item.target.track_id, url: item.url, kind: "fetch_failed", detail: "오프라인 모드, 저장본 없음" });
      continue;
    }
    const disallows = await getRobotsDisallows(parsedUrl.origin);
    if (!disallows) {
      todo.push({ track_id: item.target.track_id, url: item.url, kind: "fetch_failed", detail: "robots.txt를 읽지 못해 요청하지 않음" });
      continue;
    }
    if (blockedByRobots(parsedUrl, disallows)) {
      todo.push({ track_id: item.target.track_id, url: item.url, kind: "blocked_robots", detail: "robots.txt의 User-agent: * Disallow 경로에 해당" });
      continue;
    }
    let response: FetchResponse | undefined;
    try {
      response = await request(item.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    } catch {
      await waitFn(RETRY_DELAY_MS);
      try {
        response = await request(item.url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      } catch {
        todo.push({ track_id: item.target.track_id, url: item.url, kind: "fetch_failed", detail: "20초 제한 내 요청 실패, 10초 후 재시도도 실패" });
        continue;
      }
    }
    const html = await decodeResponse(response);
    const receivedAt = now().toISOString();
    const filename = `${createHash("sha256").update(item.url).digest("hex")}.html`;
    await writeFile(join(pagesDir, filename), html, "utf8");
    const entry = { url: item.url, filename, received_at: receivedAt };
    cache.set(item.url, entry);
    pages.set(`${item.target.track_id}:${item.kind}`, { html, date: receivedAt.slice(0, 10) });
  }
  await mkdir(dirname(indexPath), { recursive: true });
  await writeFile(indexPath, `${JSON.stringify({ pages: [...cache.values()] }, null, 2)}\n`, "utf8");

  const courseRows: ParsedCourse[] = [];
  const trackRows: Array<Record<string, string>> = [];
  const requirementsByTrack = new Map<string, { source: string; date: string; csv: string }>();
  for (const target of options.targets) {
    const curriculum = pages.get(`${target.track_id}:curriculum`);
    if (curriculum) {
      const parsed = parseCurriculum(curriculum.html, { trackId: target.track_id, url: target.curriculum_url, asOf: curriculum.date });
      courseRows.push(...parsed.courses);
      todo.push(...parsed.manualTodo);
      trackRows.push({ track_id: target.track_id, name: target.name, college: target.college, day_night: target.day_night,
        status: target.status, source: target.curriculum_url, as_of: curriculum.date });
    }
    const requirements = pages.get(`${target.track_id}:requirements`);
    if (requirements) {
      todo.push(...inspectPage(requirements.html, { trackId: target.track_id, url: target.requirements_url }));
      requirementsByTrack.set(target.track_id, { source: target.requirements_url, date: requirements.date,
        csv: flattenHtmlTable(requirements.html) });
    }
  }
  const draftDir = join(privateDir, "data-draft");
  await mkdir(join(draftDir, "requirements-raw"), { recursive: true });
  await writeFile(join(draftDir, "tracks.csv"), makeCsv(["track_id", "name", "college", "day_night", "status", "source", "as_of"], trackRows), "utf8");
  await writeFile(join(draftDir, "courses.csv"), makeCsv(["track_id", "year", "semester", "category", "course_code", "course_name", "credits", "source", "as_of"], courseRows), "utf8");
  await writeFile(join(draftDir, "manual-todo.csv"), makeCsv(["track_id", "url", "kind", "detail"], todo), "utf8");
  for (const [trackId, value] of requirementsByTrack) {
    await writeFile(join(draftDir, "requirements-raw", `${trackId}.csv`), `# source=${value.source}; as_of=${value.date}\n${value.csv}\n`, "utf8");
  }
  return { manualTodo: todo, requested, reused };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const input = await readFile(DEFAULT_TARGETS, "utf8");
  const result = await fetchAndParse({ targets: parseTargets(input), ...args });
  console.log(`페이지 요청 ${result.requested}건, 저장본 재사용 ${result.reused}건, 사람 확인 ${result.manualTodo.length}건`);
}

if (process.argv[1] && resolve(process.argv[1]).endsWith(resolve("scripts/data/fetch.ts"))) {
  main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
}
