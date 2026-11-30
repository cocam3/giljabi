import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fetchAndParse, parseRobotsDisallows, parseTargets, type FetchResponse } from "../../scripts/data/fetch";

function response(body: string, status = 200): FetchResponse {
  const bytes = new TextEncoder().encode(body);
  return { ok: status >= 200 && status < 300, status,
    headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}

describe("data fetch", () => {
  it("parses comment-aware targets and wildcard robots disallows", () => {
    expect(parseTargets("# comment\ntrack_id,name,college,day_night,status,curriculum_url,requirements_url,note\nfake,a,b,주간,운영,https://www.hansung.ac.kr/a,,")).toHaveLength(1);
    expect(parseRobotsDisallows("User-agent: *\nDisallow: /private\n\nUser-agent: Other\nDisallow: /only-other")).toEqual(["/private"]);
  });

  it("requests sequentially with at least 3 seconds between pages, then reuses saved HTML", async () => {
    const privateDir = await mkdtemp(join(tmpdir(), "giljabi-fetch-"));
    try {
      const targets = parseTargets(await readFile("tests/fixtures/data-pipeline/targets.fake.csv", "utf8"));
      const waits: number[] = [];
      const calls: string[] = [];
      const fakeFetch = async (url: string) => {
        calls.push(url);
        if (url.endsWith("robots.txt")) return response("User-agent: *\nDisallow: /blocked");
        return response(await readFile("tests/fixtures/data-pipeline/curriculum.fake.html", "utf8"));
      };
      const first = await fetchAndParse({ targets, privateDir, fetchFn: fakeFetch, waitFn: async (ms) => { waits.push(ms); }, now: () => new Date("2026-11-27T00:00:00Z") });
      expect(first.requested).toBe(3);
      expect(waits).toContain(3_000);
      expect(calls).toHaveLength(3);
      const second = await fetchAndParse({ targets, privateDir, fetchFn: async () => { throw new Error("network must not be used"); }, waitFn: async () => undefined });
      expect(second.requested).toBe(0);
      expect(second.reused).toBe(2);
      expect(await readFile(join(privateDir, "data-draft", "requirements-raw", "fake-track.csv"), "utf8")).toContain("fake");
    } finally { await rm(privateDir, { recursive: true, force: true }); }
  });

  it("rejects too-small request intervals and records disallowed URLs without fetching", async () => {
    await expect(fetchAndParse({ targets: [], intervalMs: 2_999, offline: true })).rejects.toThrow("3000ms");
    const privateDir = await mkdtemp(join(tmpdir(), "giljabi-fetch-"));
    try {
      const result = await fetchAndParse({ privateDir, offline: true,
        targets: [{ track_id: "fake", name: "fake", college: "fake", day_night: "주간", status: "운영", curriculum_url: "https://example.com/page", requirements_url: "", note: "" }],
        fetchFn: async () => { throw new Error("must not fetch"); }, waitFn: async () => undefined });
      expect(result.manualTodo).toContainEqual(expect.objectContaining({ kind: "blocked_domain" }));
      expect(result.requested).toBe(0);
    } finally { await rm(privateDir, { recursive: true, force: true }); }
  });

  it("does not request uncached URLs in offline mode", async () => {
    const privateDir = await mkdtemp(join(tmpdir(), "giljabi-fetch-offline-"));
    try {
      let fetchCalls = 0;
      const target = { track_id: "fake", name: "fake", college: "fake", day_night: "주간", status: "운영",
        curriculum_url: "https://www.hansung.ac.kr/x", requirements_url: "", note: "" };
      const result = await fetchAndParse({ privateDir, offline: true, targets: [target],
        fetchFn: async () => { fetchCalls++; throw new Error("offline mode must not request"); }, waitFn: async () => undefined });
      expect(fetchCalls).toBe(0);
      expect(result.manualTodo).toContainEqual({ track_id: "fake", url: target.curriculum_url,
        kind: "fetch_failed", detail: "오프라인 모드, 저장본 없음" });
    } finally { await rm(privateDir, { recursive: true, force: true }); }
  });

  it("honors robots.txt and retries a failed page once before moving to the next URL", async () => {
    const privateDir = await mkdtemp(join(tmpdir(), "giljabi-fetch-"));
    try {
      const base = parseTargets(await readFile("tests/fixtures/data-pipeline/targets.fake.csv", "utf8"))[0];
      const blockedCalls: string[] = [];
      const blocked = await fetchAndParse({ privateDir: join(privateDir, "blocked"),
        targets: [{ ...base, curriculum_url: "https://www.hansung.ac.kr/private/course", requirements_url: "" }],
        fetchFn: async (url) => { blockedCalls.push(url); return response("User-agent: *\nDisallow: /private"); }, waitFn: async () => undefined });
      expect(blockedCalls).toEqual(["https://www.hansung.ac.kr/robots.txt"]);
      expect(blocked.manualTodo).toContainEqual(expect.objectContaining({ kind: "blocked_robots" }));

      const waits: number[] = [];
      const calls: string[] = [];
      const targets = [
        { ...base, curriculum_url: "https://www.hansung.ac.kr/fail", requirements_url: "" },
        { ...base, track_id: "fake-track-2", curriculum_url: "https://www.hansung.ac.kr/next", requirements_url: "" },
      ];
      const failed = await fetchAndParse({ privateDir: join(privateDir, "retry"), targets,
        fetchFn: async (url) => {
          calls.push(url);
          if (url.endsWith("robots.txt")) return response("User-agent: *");
          if (url.endsWith("/fail")) return response("failed", 503);
          return response(await readFile("tests/fixtures/data-pipeline/curriculum.fake.html", "utf8"));
        }, waitFn: async (ms) => { waits.push(ms); } });
      expect(calls.filter((url) => url.endsWith("/fail"))).toHaveLength(2);
      expect(calls).toContain("https://www.hansung.ac.kr/next");
      expect(waits).toContain(10_000);
      expect(failed.manualTodo).toContainEqual(expect.objectContaining({ kind: "fetch_failed", url: targets[0].curriculum_url }));
    } finally { await rm(privateDir, { recursive: true, force: true }); }
  });
});
