import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as listRoute from "@/app/api/roadmaps/route";
import * as detailRoute from "@/app/api/roadmaps/[id]/route";
import * as importRoute from "@/app/api/roadmaps/[id]/import/route";
import * as reportRoute from "@/app/api/roadmaps/[id]/report/route";
import * as publicRepository from "@/lib/db/publicRepository";
import * as server from "@/lib/db/server";
import { createMemoryRepository, defaultStore, type MemoryStore } from "@/lib/db/memoryRepository";
import { createPublicMemoryRepository, createPublicMemoryState } from "@/lib/db/publicMemory";
import { DEV_USER_COOKIE_NAME, DEV_USER_IDS } from "@/lib/db/devAuth";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { MAX_ROADMAPS } from "@/lib/roadmap/limits";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap/schema";

const mocks = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({
  get: (name: string) => { const value = mocks.cookieJar.get(name); return value === undefined ? undefined : { name, value }; },
  getAll: () => Array.from(mocks.cookieJar, ([name, value]) => ({ name, value })),
})) }));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(), connection: vi.fn(async () => {}),
}));

const origin = "http://localhost:3000";
const id = "demo-20261215-99";
function roadmap(key = id): Roadmap {
  return roadmapSchema.parse({
    id: key, name: "PRIVATE_TITLE_MARKER", track1Id: "FAKE-T01", track2Id: "FAKE-T02", career: "Fake Dev %_", isPublic: true, showSeasonal: false,
    createdAt: "2026-12-15T00:00:00.000Z", updatedAt: "2026-12-15T00:00:00.000Z",
    fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "PRIVATE_PLAN_MARKER" })),
    items: [{ id: "PRIVATE_ITEM_MARKER", term: "1-1", kind: "otherCourse", name: "가짜 기타 교과", credits: 98.7, completed: true, memo: "PRIVATE_MEMO_MARKER" }],
  });
}
function request(path = "", method = "GET", body?: unknown, headers?: HeadersInit): Request {
  return new Request(`${origin}/api/roadmaps${path}`, { method,
    headers: { Origin: origin, "Content-Type": "application/json", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function dispatch(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (path === "/api/roadmaps") return listRoute.GET(req);
  const match = path.match(/^\/api\/roadmaps\/([^/]+)(?:\/(import|report))?$/);
  if (!match) throw new Error("가짜 라우터에 없는 경로");
  const context = { params: Promise.resolve({ id: decodeURIComponent(match[1]) }) };
  if (match[2] === "import") return importRoute.POST(req, context);
  if (match[2] === "report") return reportRoute.POST(req, context);
  return detailRoute.GET(req, context);
}
async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status); expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ code, error: expect.any(String) });
}
const endpoints = [["GET", ""], ["GET", `/${id}`], ["POST", `/${id}/import`], ["POST", `/${id}/report`]] as const;
let store: MemoryStore;
let state: ReturnType<typeof createPublicMemoryState>;
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  mocks.cookieJar.clear(); store = new Map(); state = createPublicMemoryState(); state.examples = Promise.resolve([]);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
function useMemory() {
  vi.spyOn(publicRepository, "getServerPublicRoadmapRepository").mockImplementation(async () => createPublicMemoryRepository(null, { store, state }));
  return createMemoryRepository("PRIVATE_OWNER_MARKER", { store });
}

describe("공개 API", () => {
  it("로그인 없이 모든 API를 쓰고 예시 ID·no-store·204를 지킨다", async () => {
    const privateRepo = useMemory(); await privateRepo.saveRoadmap(roadmap());
    for (const [method, path] of endpoints) {
      const response = await dispatch(request(path, method, path.endsWith("report") ? { reason: "privacy" } : undefined));
      expect(response.status).toBe(method === "GET" ? 200 : 204); expect(response.headers.get("Cache-Control")).toBe("no-store");
      if (method === "POST") expect(await response.text()).toBe("");
    }
    expect(state.importCounts.get(id)).toBe(1); expect(state.reports.get(id)?.get("privacy")).toBe(1);
  });
  it("JSON 전체에 비공개 필드·계정 ID·기타 과목 학점이 없다", async () => {
    const repo = useMemory(); await repo.saveRoadmap(roadmap());
    for (const path of ["", `/${id}`]) {
      const response = await dispatch(request(path)); expect(response.status).toBe(200);
      const text = await response.text();
      for (const secret of ["PRIVATE_", "completed", "done", "memo", "fiveYearPlan", "owner", "credits", "98.7", "createdAt", "updatedAt"]) expect(text).not.toContain(secret);
    }
  });
  it("비공개·숨김·빈 항목·없는 ID는 404이고 집계·신고는 동일한 204다", async () => {
    const repo = useMemory();
    await repo.saveRoadmap({ ...roadmap("private"), isPublic: false }); await repo.saveRoadmap(roadmap("hidden"));
    await repo.saveRoadmap({ ...roadmap("empty"), items: [] }); state.hiddenIds.add("hidden");
    expect(await (await dispatch(request())).json()).toEqual({ roadmaps: [], total: 0 });
    for (const key of ["private", "hidden", "empty", "missing"]) {
      await expectError(await dispatch(request(`/${key}`)), 404, "not_found");
      for (const action of ["import", "report"]) expect((await dispatch(request(`/${key}/${action}`, "POST", { reason: "other" }))).status).toBe(204);
    }
    expect([...state.importCounts.keys()]).toEqual(["empty"]); expect([...state.reports.keys()]).toEqual(["empty"]);
  });
  it("20·21번째 페이지 경계·트랙 역순·리터럴 검색·유형 필터", async () => {
    useMemory();
    // 학생별 저장 상한 안에서 여러 학생의 공개 목록을 구성한다.
    for (let index = 0; index < 21; index++) {
      const repo = createMemoryRepository(`PRIVATE_OWNER_MARKER-${Math.floor(index / MAX_ROADMAPS)}`, { store });
      await repo.saveRoadmap(roadmap(`fake-${String(index).padStart(2, "0")}`));
    }
    state.examples = Promise.resolve([{ roadmap: roadmap(id), copyCount: 50 }]);
    const first = await (await dispatch(request("?type=student&trackA=FAKE-T02&trackB=FAKE-T01&career=%25_"))).json();
    expect(first.total).toBe(21); expect(first.roadmaps).toHaveLength(20);
    const next = await (await dispatch(request("?type=student&offset=20"))).json();
    expect(next.total).toBe(21); expect(next.roadmaps.map((r: { id: string }) => r.id)).toEqual(["fake-20"]);
    const example = await (await dispatch(request("?type=example"))).json(); expect(example.total).toBe(1); expect(example.roadmaps[0]).toMatchObject({ id, isExample: true, importCount: 50 });
  });
  it.each(["trackA=" + "x".repeat(65), "trackB=" + "x".repeat(65), "career=" + "x".repeat(101), "type=all", "offset=-1", "offset=1.2", "offset=NaN", "offset=9007199254740992", "offset=1&offset=2", "limit=50", "unknown=1"])("잘못된 조건 %s는 400", async (query) => {
    useMemory(); await expectError(await dispatch(request(`?${query}`)), 400, "invalid");
  });
  it("글자 수 상한과 빈 조건, 큰 offset을 허용한다", async () => {
    useMemory();
    for (const query of ["trackA=" + "x".repeat(64), "trackB=" + "x".repeat(64), "career=" + "x".repeat(100), "trackA=&trackB=&career=&type=&offset=", "offset=10001"]) {
      expect((await dispatch(request(`?${query}`))).status).toBe(200);
    }
  });
  it.each([{}, { reason: "unknown" }, { reason: 1 }, { reason: "privacy", text: "PRIVATE_TEXT" }, null])("잘못된 신고 %j는 400", async (body) => {
    useMemory(); await expectError(await dispatch(request(`/${id}/report`, "POST", body)), 400, "invalid");
    expect(state.reports.size).toBe(0);
  });
  it("네 가지 신고 이유를 허용하고 잘못된 JSON은 400이다", async () => {
    useMemory();
    for (const reason of ["privacy", "abuse", "spam", "other"]) expect((await dispatch(request(`/${id}/report`, "POST", { reason }))).status).toBe(204);
    for (const body of ["", "{PRIVATE_BROKEN_JSON"]) await expectError(await dispatch(new Request(`${origin}/api/roadmaps/${id}/report`, { method: "POST", body })), 400, "invalid");
  });
  it("ID 길이 상한·공백·제어문자 검사를 세 경로에 적용한다", async () => {
    useMemory();
    for (const bad of ["x".repeat(129), "bad id", "bad\u0000id"]) for (const suffix of ["", "/import", "/report"]) {
      await expectError(await dispatch(request(`/${encodeURIComponent(bad)}${suffix}`, suffix ? "POST" : "GET", suffix ? { reason: "other" } : undefined)), 400, "invalid");
    }
    await expectError(await dispatch(request(`/${"x".repeat(128)}`)), 404, "not_found");
  });
  it.each(["import", "report"])("다른 출처 %s는 403, Origin 없는 요청은 허용한다", async (action) => {
    useMemory();
    for (const foreign of ["https://other.example", "null", "http://localhost:3001", `${origin}.evil.example`]) {
      await expectError(await dispatch(request(`/${id}/${action}`, "POST", { reason: "privacy" }, { Origin: foreign })), 403, "forbidden");
    }
    expect((await dispatch(new Request(`${origin}/api/roadmaps/${id}/${action}`, { method: "POST", body: JSON.stringify({ reason: "privacy" }) }))).status).toBe(204);
  });
  it.each(["import", "report"])("%s에 실제·선언 본문 크기 제한을 적용한다", async (action) => {
    useMemory();
    const url = `${origin}/api/roadmaps/${id}/${action}`;
    for (const length of [undefined, "1"]) {
      const headers = new Headers({ Origin: origin }); if (length) headers.set("Content-Length", length);
      await expectError(await dispatch(new Request(url, { method: "POST", headers, body: "가".repeat(70000) })), 413, "quota");
    }
    await expectError(await dispatch(request(`/${id}/${action}`, "POST", {}, { "Content-Length": String(200 * 1024 + 1) })), 413, "quota");
    const json = JSON.stringify({ reason: "privacy" }); const body = json + " ".repeat(200 * 1024 - json.length);
    expect((await dispatch(new Request(url, { method: "POST", body }))).status).toBe(204);
    await expectError(await dispatch(new Request(url, { method: "POST", body: body + " " })), 413, "quota");
  });
  it("알 수 없는 저장소 오류는 고정 코드만 로그에 남긴다", async () => {
    vi.spyOn(publicRepository, "getServerPublicRoadmapRepository").mockRejectedValue(new Error("PRIVATE_DB_MARKER"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await dispatch(request()); await expectError(response.clone(), 503, "unavailable");
    expect(await response.text()).not.toContain("PRIVATE_DB_MARKER"); expect(log.mock.calls).toEqual([["PUBLIC_ROADMAP_API_UNAVAILABLE"]]);
  });
  it("저장소 오류 메시지 원문은 내보내지 않는다", async () => {
    vi.spyOn(publicRepository, "getServerPublicRoadmapRepository").mockRejectedValue(new RoadmapStorageError("unavailable", "PRIVATE_DB_MARKER"));
    const response = await dispatch(request()); expect(response.status).toBe(503); expect(await response.json()).toEqual({ code: "unavailable", error: new RoadmapStorageError("unavailable").message });
  });
});

describe("공개 저장소 선택", () => {
  it.each(endpoints)("none의 %s %s는 로그인 없이 503", async (method, path) => {
    vi.stubEnv("NODE_ENV", "production");
    await expectError(await dispatch(request(path, method, method === "POST" ? { reason: "privacy" } : undefined)), 503, "unavailable");
  });
  it("실제 개발 저장소에서 기본 저장소를 공유하고 내 것 가져오기를 세지 않는다", async () => {
    const privateRepo = createMemoryRepository(DEV_USER_IDS.student); const saved = roadmap("fake-api-shared");
    await privateRepo.saveRoadmap(saved);
    try {
      expect(defaultStore().get(DEV_USER_IDS.student)?.roadmaps.some((r) => r.id === saved.id)).toBe(true);
      mocks.cookieJar.set(DEV_USER_COOKIE_NAME, "student");
      const own = await publicRepository.getServerPublicRoadmapRepository();
      const before = (await own.get(saved.id))!.importCount; await own.recordImport(saved.id);
      expect((await own.get(saved.id))?.importCount).toBe(before);
      mocks.cookieJar.clear(); const anon = await publicRepository.getServerPublicRoadmapRepository(); await anon.recordImport(saved.id);
      expect((await own.get(saved.id))?.importCount).toBe(before + 1);
    } finally { await privateRepo.deleteRoadmap(saved.id); }
  });
  it("Supabase 모드는 학생 세션 클라이언트로 열고 클라이언트가 없으면 503", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    const original = await server.createSupabaseServerClient(); expect(original).not.toBeNull();
    const spy = vi.spyOn(server, "createSupabaseServerClient").mockResolvedValue(original);
    const repository = await publicRepository.getServerPublicRoadmapRepository(); expect(await repository.get(id)).toBeNull(); expect(spy).toHaveBeenCalledOnce();
    spy.mockResolvedValue(null); await expectError(await dispatch(request()), 503, "unavailable");
  });
});
