import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as login } from "@/app/api/auth/login/route";
import * as profileRoute from "@/app/api/me/profile/route";
import * as listRoute from "@/app/api/me/roadmaps/route";
import * as roadmapRoute from "@/app/api/me/roadmaps/[id]/route";
import * as primaryRoute from "@/app/api/me/roadmaps/[id]/primary/route";
import * as checksRoute from "@/app/api/me/non-credit-checks/route";
import * as dataRoute from "@/app/api/me/data/route";
import * as serverRepository from "@/lib/db/repository";
import * as auth from "@/lib/db/auth";
import { DEV_USER_COOKIE_NAME, DEV_USER_IDS } from "@/lib/db/devAuth";
import { createMemoryRepository } from "@/lib/db/memoryRepository";
import { createApiRepository } from "@/lib/db/apiRepository";
import { createLocalRepository } from "@/lib/roadmap/localRepository";
import { addItem, createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { MAX_ROADMAP_ITEMS } from "@/lib/roadmap/limits";
import type { Profile, Roadmap } from "@/lib/roadmap/schema";

const mocks = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = mocks.cookieJar.get(name);
      return value === undefined ? undefined : { name, value };
    },
    getAll: () => Array.from(mocks.cookieJar, ([name, value]) => ({ name, value })),
  })),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(), connection: vi.fn(async () => {}),
}));

const origin = "http://localhost:3000";
const firstId = "00000000-0000-4000-8000-000000000010";
const secondId = "00000000-0000-4000-8000-000000000020";
const thirdId = "00000000-0000-4000-8000-000000000030";
const fixedNow = () => new Date("2026-12-02T00:00:00.000Z");
const profile = (): Profile => ({ admissionYear: 2025, dayNight: "주간", currentYear: 1, currentSemester: 1 });
const roadmap = (id = firstId, date = "2026-01-01T00:00:00.000Z") => createRoadmap(
  { name: "가짜 계획", track1Id: "FAKE-T01", track2Id: null, career: "" }, { id, now: new Date(date) },
);
const itemRoadmap = () => {
  const result = addItem(roadmap(), { kind: "otherCourse", id: "fake-item", term: "1-1", name: "가짜 교과", credits: 1 }, { now: fixedNow() });
  if (!result.ok) throw new Error("unexpected duplicate");
  return result.roadmap;
};

async function dispatch(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname;
  const method = request.method;
  if (path === "/api/me/profile") return method === "GET" ? profileRoute.GET(request) : profileRoute.PUT(request);
  if (path === "/api/me/roadmaps") return listRoute.GET(request);
  if (path === "/api/me/non-credit-checks") return method === "GET" ? checksRoute.GET(request) : checksRoute.PUT(request);
  if (path === "/api/me/data") return dataRoute.DELETE(request);
  const match = path.match(/^\/api\/me\/roadmaps\/([^/]+)(\/primary)?$/);
  if (!match) throw new Error(`가짜 라우터에 없는 경로: ${path}`);
  const context = { params: Promise.resolve({ id: decodeURIComponent(match[1]) }) };
  if (match[2]) return primaryRoute.POST(request, context);
  if (method === "GET") return roadmapRoute.GET(request, context);
  if (method === "PUT") return roadmapRoute.PUT(request, context);
  return roadmapRoute.DELETE(request, context);
}

function request(path: string, method = "GET", body?: unknown, headers?: HeadersInit) {
  return new Request(`${origin}/api/me${path}`, {
    method, headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const routeFetch: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  headers.set("Origin", origin);
  return dispatch(new Request(new URL(String(input), origin), { ...init, headers }));
};

async function signIn(role: "student" | "admin" = "student") {
  const response = await login(new Request(`${origin}/api/auth/login?as=${role}`));
  for (const cookie of response.cookies.getAll()) mocks.cookieJar.set(cookie.name, cookie.value);
  expect(response.status).toBe(302);
}

beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  mocks.cookieJar.clear();
  for (const userId of Object.values(DEV_USER_IDS)) await createMemoryRepository(userId).clearAll();
});
afterEach(async () => {
  for (const userId of Object.values(DEV_USER_IDS)) await createMemoryRepository(userId).clearAll();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const endpoints = [
  ["GET", "/profile"], ["PUT", "/profile"], ["GET", "/roadmaps"],
  ["GET", `/roadmaps/${firstId}`], ["PUT", `/roadmaps/${firstId}`], ["DELETE", `/roadmaps/${firstId}`],
  ["POST", `/roadmaps/${firstId}/primary`], ["GET", "/non-credit-checks"], ["PUT", "/non-credit-checks"], ["DELETE", "/data"],
] as const;

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: expect.any(String), code });
}

describe("내 계정 API 인증·보안", () => {
  it.each(endpoints)("로그인 없는 %s %s는 401", async (method, path) => {
    const response = await dispatch(request(path, method));
    await expectError(response.clone(), 401, "unauthorized");
    expect(await response.json()).toEqual({ code: "unauthorized", error: "로그인이 풀렸습니다. 다시 로그인해 주세요." });
  });

  it.each(endpoints)("none 모드의 %s %s는 개발 쿠키가 있어도 503", async (method, path) => {
    mocks.cookieJar.set(DEV_USER_COOKIE_NAME, "admin");
    vi.stubEnv("NODE_ENV", "production");
    await expectError(await dispatch(request(path, method)), 503, "unavailable");
  });

  it.each(endpoints.filter(([method]) => method !== "GET"))("다른 출처의 %s %s는 403", async (method, path) => {
    await signIn();
    for (const foreignOrigin of ["https://other.example", "null", "http://localhost:3001", `${origin}.evil.example`]) {
      await expectError(await dispatch(request(path, method, {}, { Origin: foreignOrigin })), 403, "forbidden");
    }
    expect(await createMemoryRepository(DEV_USER_IDS.student).listRoadmaps()).toEqual([]);
  });

  it("Origin 없는 curl 요청도 로그인 쿠키로 사용할 수 있다", async () => {
    await signIn();
    const response = await profileRoute.PUT(new Request(`${origin}/api/me/profile`, { method: "PUT", body: JSON.stringify(profile()) }));
    expect(response.status).toBe(204);
  });

  it("학생과 관리자 쿠키의 조회·저장·대표·삭제·전체 삭제가 분리된다", async () => {
    await signIn();
    const student = createApiRepository(routeFetch);
    const saved = itemRoadmap();
    saved.fiveYearPlan[0].text = "가짜 비공개 계획";
    await student.saveProfile(profile());
    await student.saveRoadmap(saved);
    await student.setNonCreditCheck("FAKE-STUDENT", true);
    await signIn("admin");
    const admin = createApiRepository(routeFetch);
    expect(await admin.getProfile()).toBeNull();
    expect(await admin.getRoadmap(firstId)).toBeNull();
    expect(await admin.listRoadmaps()).toEqual([]);
    expect(await admin.getPrimaryRoadmapId()).toBeNull();
    expect(await admin.getNonCreditChecks()).toEqual({});
    await expect(admin.setPrimaryRoadmap(firstId)).rejects.toEqual(new RoadmapStorageError("not_found"));
    await admin.deleteRoadmap(firstId);
    await admin.clearAll();
    await admin.saveRoadmap({ ...roadmap(), name: "가짜 관리자 계획" });
    await admin.saveProfile({ ...profile(), currentYear: 4 });
    await admin.setNonCreditCheck("FAKE-ADMIN", false);
    await signIn();
    expect(await student.getRoadmap(firstId)).toEqual(saved);
    expect(await student.getProfile()).toEqual(profile());
    expect(await student.getNonCreditChecks()).toEqual({ "FAKE-STUDENT": true });
    await student.clearAll();
    // 전체 삭제 후에도 로그인은 유지되고 관리자 데이터는 남는다.
    expect(await auth.getCurrentUserId()).toBe(DEV_USER_IDS.student);
    await signIn("admin");
    expect((await admin.getRoadmap(firstId))?.name).toBe("가짜 관리자 계획");
    expect((await admin.getProfile())?.currentYear).toBe(4);
    expect(await admin.getNonCreditChecks()).toEqual({ "FAKE-ADMIN": false });
  });
});

describe("API 본문·응답 검증", () => {
  it("저장 상한 초과는 409와 limit을 반환하고 API 저장소가 같은 오류를 돌려준다", async () => {
    await signIn();
    const saved = itemRoadmap();
    const oversized = { ...saved, items: Array.from({ length: MAX_ROADMAP_ITEMS + 1 }, (_, index) => ({ ...saved.items[0], id: `fake-${index}` })) };
    const response = await roadmapRoute.PUT(request(`/roadmaps/${saved.id}`, "PUT", oversized), { params: Promise.resolve({ id: saved.id }) });
    await expectError(response.clone(), 409, "limit");
    expect(await response.json()).toEqual({ code: "limit", error: new RoadmapStorageError("limit").message });
    await expect(createApiRepository(routeFetch).saveRoadmap(oversized)).rejects.toEqual(new RoadmapStorageError("limit"));
    expect(await createMemoryRepository(DEV_USER_IDS.student).listRoadmaps()).toEqual([]);
  });

  it.each([
    ["/profile", { admissionYear: 0 }], ["/profile", null],
    [`/roadmaps/${firstId}`, { ...roadmap(), name: " " }],
    [`/roadmaps/${firstId}`, { ...roadmap(), fiveYearPlan: [] }],
    [`/roadmaps/${firstId}`, { ...roadmap(), id: secondId }],
    ["/non-credit-checks", { ruleId: " ", done: true }],
    ["/non-credit-checks", { ruleId: "FAKE", done: "true" }],
  ])("잘못된 PUT %s 본문은 400", async (path, body) => {
    await signIn();
    await expectError(await dispatch(request(path as string, "PUT", body)), 400, "invalid");
  });

  it("깨진 JSON·빈 본문은 400이고 원문을 응답에 넣지 않는다", async () => {
    await signIn();
    for (const body of ["", "{비공개 원문"]) {
      await expectError(await profileRoute.PUT(new Request(`${origin}/api/me/profile`, { method: "PUT", body })), 400, "invalid");
    }
  });

  it.each([undefined, "1"])("Content-Length=%s여도 실제 UTF-8 본문이 200KB를 넘으면 413", async (length) => {
    await signIn();
    const body = JSON.stringify({ extra: "가".repeat(70000) });
    expect(body.length).toBeLessThan(200 * 1024);
    const headers = new Headers({ Origin: origin });
    if (length) headers.set("Content-Length", length);
    const response = await profileRoute.PUT(new Request(`${origin}/api/me/profile`, { method: "PUT", headers, body }));
    await expectError(response, 413, "quota");
    expect(await createMemoryRepository(DEV_USER_IDS.student).getProfile()).toBeNull();
  });

  it("분할 스트림의 누적 크기도 제한하고 초과 시 읽기를 중단한다", async () => {
    await signIn();
    const cancel = vi.fn();
    let count = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) { count++; controller.enqueue(new Uint8Array(80 * 1024)); }, cancel,
    }, { highWaterMark: 0 });
    const init: RequestInit & { duplex: "half" } = { method: "PUT", body, duplex: "half" };
    await expectError(await profileRoute.PUT(new Request(`${origin}/api/me/profile`, init)), 413, "quota");
    expect(count).toBe(3);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it.each(["PUT", "POST", "DELETE"])("%s 본문 제한과 선언된 Content-Length 초과를 적용한다", async (method) => {
    await signIn();
    const path = method === "PUT" ? "/profile" : method === "POST" ? `/roadmaps/${firstId}/primary` : "/data";
    await expectError(await dispatch(request(path, method, {}, { "Content-Length": String(200 * 1024 + 1) })), 413, "quota");
  });

  it("정확히 200KB는 허용하고 초과 1바이트는 거절한다", async () => {
    await signIn();
    const json = JSON.stringify(profile());
    const body = json + " ".repeat(200 * 1024 - new TextEncoder().encode(json).byteLength);
    expect((await profileRoute.PUT(new Request(`${origin}/api/me/profile`, { method: "PUT", body }))).status).toBe(204);
    await expectError(await profileRoute.PUT(new Request(`${origin}/api/me/profile`, { method: "PUT", body: body + " " })), 413, "quota");
  });

  it.each([
    ["invalid", 400], ["not_found", 404], ["limit", 409], ["quota", 413], ["unavailable", 503], ["unauthorized", 401],
  ] as const)("저장소 %s를 %s로 변환하고 오류 원문은 숨긴다", async (code, status) => {
    await signIn();
    vi.spyOn(serverRepository, "getServerRoadmapRepository").mockRejectedValue(new RoadmapStorageError(code, "비공개 행 내용"));
    const response = await profileRoute.GET(request("/profile"));
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ code, error: new RoadmapStorageError(code).message });
  });

  it("인증 오류를 503으로 처리하고 고정 코드만 로그에 남긴다", async () => {
    vi.spyOn(auth, "getCurrentUserId").mockRejectedValue(new Error("비공개 인증 원문"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectError(await profileRoute.GET(request("/profile")), 503, "unavailable");
    expect(log.mock.calls).toEqual([["ROADMAP_API_UNAVAILABLE"]]);
  });

  it("모든 정상 응답은 no-store이고 목록은 대표 ID를 함께 반환한다", async () => {
    await signIn();
    for (const [method, path] of endpoints) {
      const body = path === "/profile" ? profile() : path === "/non-credit-checks" ? { ruleId: "FAKE", done: true } : roadmap();
      // primary가 호출될 때까지 삭제된 첫 로드맵을 다시 준비한다.
      await createMemoryRepository(DEV_USER_IDS.student).saveRoadmap(roadmap());
      const response = await dispatch(request(path, method, method === "PUT" ? body : undefined));
      expect(response.status).toBe(method === "GET" ? 200 : 204);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      if (path === "/roadmaps") expect(await response.json()).toEqual({ roadmaps: [roadmap()], primaryRoadmapId: firstId });
    }
  });
});

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

// T-036 시나리오를 기존 테스트 수정 없이 API → route → 메모리 경로에도 적용한다.
const factories: { name: string; create: () => () => RoadmapRepository }[] = [
  { name: "로컬", create: () => {
    const storage = new FakeStorage();
    return () => createLocalRepository({ storage, now: fixedNow });
  } },
  { name: "API → route → 메모리", create: () => () => createApiRepository(routeFetch) },
];

describe.each(factories)("$name 저장소 공통 동작", ({ create }) => {
  beforeEach(async () => { await signIn(); });

  it("빈 저장소는 프로필·대표·로드맵이 없고 체크는 비어 있다", async () => {
    const repo = create()();
    expect(await repo.getProfile()).toBeNull();
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
    expect(await repo.getRoadmap("missing")).toBeNull();
    expect(await repo.listRoadmaps()).toEqual([]);
    expect(await repo.getNonCreditChecks()).toEqual({});
  });

  it("새 저장소에서도 기본 정보·항목·5년 계획·체크·대표를 읽는다", async () => {
    const open = create();
    const repo = open();
    const saved = itemRoadmap();
    saved.fiveYearPlan[0] = { chips: ["취업"], text: "가짜 계획" };
    await repo.saveProfile(profile());
    await repo.saveRoadmap(saved);
    await repo.setNonCreditCheck("FAKE-RULE01", true);
    const reloaded = open();
    expect(await reloaded.getProfile()).toEqual(profile());
    expect(await reloaded.getRoadmap(saved.id)).toEqual(saved);
    expect(await reloaded.listRoadmaps()).toEqual([saved]);
    expect(await reloaded.getPrimaryRoadmapId()).toBe(saved.id);
    expect(await reloaded.getNonCreditChecks()).toEqual({ "FAKE-RULE01": true });
  });

  it("첫 저장을 대표로 두고 명시적으로 바꾸며 다른 저장·삭제로는 바꾸지 않는다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap(secondId, "2026-02-01T00:00:00.000Z"));
    expect(await repo.getPrimaryRoadmapId()).toBe(firstId);
    await repo.setPrimaryRoadmap(secondId);
    await repo.saveRoadmap({ ...roadmap(), name: "바꾼 이름" });
    await repo.deleteRoadmap(firstId);
    expect(await repo.getPrimaryRoadmapId()).toBe(secondId);
  });

  it("대표 삭제 시 updatedAt 최신을 고르고 마지막 삭제 후 null로 되돌린다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap(secondId, "2026-03-01T00:00:00.000Z"));
    await repo.saveRoadmap(roadmap(thirdId, "2026-02-01T00:00:00.000Z"));
    await repo.deleteRoadmap(firstId);
    expect(await repo.getPrimaryRoadmapId()).toBe(secondId);
    await repo.deleteRoadmap(secondId);
    expect(await repo.getPrimaryRoadmapId()).toBe(thirdId);
    await repo.deleteRoadmap(thirdId);
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
    await repo.saveRoadmap(roadmap());
    expect(await repo.getPrimaryRoadmapId()).toBe(firstId);
  });

  it("updatedAt 내림차순으로 정렬하고 동률이면 저장 순서를 유지한다", async () => {
    const repo = create()();
    const second = roadmap(secondId, "2026-02-01T00:00:00.000Z");
    const third = roadmap(thirdId, "2026-02-01T00:00:00.000Z");
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(second);
    await repo.saveRoadmap(third);
    expect((await repo.listRoadmaps()).map((entry) => entry.id)).toEqual([secondId, thirdId, firstId]);
    await repo.deleteRoadmap(firstId);
    expect(await repo.getPrimaryRoadmapId()).toBe(secondId);
    const updated = { ...third, updatedAt: "2026-03-01T00:00:00.000Z", name: "바꾼 이름" };
    await repo.saveRoadmap(updated);
    expect(await repo.listRoadmaps()).toEqual([updated, second]);
    expect(await repo.getPrimaryRoadmapId()).toBe(secondId);
  });

  it("없는 대표 지정은 not_found이고 없는 로드맵 삭제는 아무것도 바꾸지 않는다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await expect(repo.setPrimaryRoadmap("missing")).rejects.toEqual(new RoadmapStorageError("not_found"));
    await repo.deleteRoadmap("missing");
    expect(await repo.listRoadmaps()).toEqual([roadmap()]);
    expect(await repo.getPrimaryRoadmapId()).toBe(firstId);
  });

  it("검증 실패는 invalid이며 기존 프로필·로드맵·대표를 보존한다", async () => {
    const repo = create()();
    const saved = itemRoadmap();
    await repo.saveProfile(profile());
    await repo.saveRoadmap(saved);
    await expect(repo.saveProfile({ ...profile(), admissionYear: 0 })).rejects.toEqual(new RoadmapStorageError("invalid"));
    for (const invalid of [
      { ...saved, name: " " }, { ...saved, name: "x".repeat(41) }, { ...saved, updatedAt: "invalid-date" },
      { ...saved, fiveYearPlan: [] }, { ...saved, items: [{ ...saved.items[0], credits: -1 }] } as Roadmap,
    ]) await expect(repo.saveRoadmap(invalid)).rejects.toEqual(new RoadmapStorageError("invalid"));
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.listRoadmaps()).toEqual([saved]);
    expect(await repo.getPrimaryRoadmapId()).toBe(firstId);
  });

  it("문자열을 다듬고 스키마 밖 필드는 저장하지 않는다", async () => {
    const repo = create()();
    await repo.saveProfile({ ...profile(), extra: "discard" } as Profile);
    await repo.saveRoadmap({ ...roadmap(), id: ` ${firstId} `, name: " 이름 ", extra: "discard" } as Roadmap);
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.getRoadmap(firstId)).toEqual({ ...roadmap(), name: "이름" });
    expect(await repo.getPrimaryRoadmapId()).toBe(firstId);
  });

  it("비학점 키를 다듬고 false도 저장하며 잘못된 체크는 거절한다", async () => {
    const repo = create()();
    await repo.setNonCreditCheck(" FAKE-RULE01 ", true);
    await repo.setNonCreditCheck("FAKE-RULE02", true);
    await repo.setNonCreditCheck("FAKE-RULE01", false);
    await expect(repo.setNonCreditCheck(" ", true)).rejects.toEqual(new RoadmapStorageError("invalid"));
    await expect(repo.setNonCreditCheck("FAKE-RULE03", "true" as unknown as boolean)).rejects.toEqual(new RoadmapStorageError("invalid"));
    const checks = await repo.getNonCreditChecks();
    checks["FAKE-RULE02"] = false;
    expect(await repo.getNonCreditChecks()).toEqual({ "FAKE-RULE01": false, "FAKE-RULE02": true });
  });

  it("clearAll은 전체 학생 데이터를 지우고 다시 저장할 수 있다", async () => {
    const open = create();
    const repo = open();
    await repo.saveProfile(profile());
    await repo.saveRoadmap(itemRoadmap());
    await repo.setNonCreditCheck("FAKE-RULE01", true);
    await repo.clearAll();
    await repo.clearAll();
    const reloaded = open();
    expect(await reloaded.getProfile()).toBeNull();
    expect(await reloaded.listRoadmaps()).toEqual([]);
    expect(await reloaded.getPrimaryRoadmapId()).toBeNull();
    expect(await reloaded.getNonCreditChecks()).toEqual({});
    await reloaded.saveRoadmap(roadmap());
    expect(await reloaded.getPrimaryRoadmapId()).toBe(firstId);
  });
});
