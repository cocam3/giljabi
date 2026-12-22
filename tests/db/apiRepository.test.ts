import { describe, expect, it, vi } from "vitest";
import { createApiRepository } from "@/lib/db/apiRepository";
import { createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import type { Profile } from "@/lib/roadmap/schema";

const profile: Profile = { admissionYear: 2025, dayNight: "주간", currentYear: 1, currentSemester: 1 };
const roadmap = createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T01", track2Id: null, career: "" }, { id: "fake/id ?#한글" });
const path = `/roadmaps/${encodeURIComponent(roadmap.id)}`;
type Scenario = {
  name: keyof RoadmapRepository; path: string; method: string; body?: unknown; response?: unknown; expected?: unknown;
  call: (repo: RoadmapRepository) => Promise<unknown>;
};
const scenarios: Scenario[] = [
  { name: "getProfile", path: "/profile", method: "GET", response: profile, expected: profile, call: (repo) => repo.getProfile() },
  { name: "saveProfile", path: "/profile", method: "PUT", body: profile, call: (repo) => repo.saveProfile(profile) },
  { name: "listRoadmaps", path: "/roadmaps", method: "GET", response: { roadmaps: [roadmap], primaryRoadmapId: roadmap.id }, expected: [roadmap], call: (repo) => repo.listRoadmaps() },
  { name: "getRoadmap", path, method: "GET", response: roadmap, expected: roadmap, call: (repo) => repo.getRoadmap(roadmap.id) },
  { name: "saveRoadmap", path, method: "PUT", body: roadmap, call: (repo) => repo.saveRoadmap(roadmap) },
  { name: "deleteRoadmap", path, method: "DELETE", call: (repo) => repo.deleteRoadmap(roadmap.id) },
  { name: "getPrimaryRoadmapId", path: "/roadmaps", method: "GET", response: { roadmaps: [roadmap], primaryRoadmapId: roadmap.id }, expected: roadmap.id, call: (repo) => repo.getPrimaryRoadmapId() },
  { name: "setPrimaryRoadmap", path: `${path}/primary`, method: "POST", call: (repo) => repo.setPrimaryRoadmap(roadmap.id) },
  { name: "getNonCreditChecks", path: "/non-credit-checks", method: "GET", response: { "FAKE-RULE": false }, expected: { "FAKE-RULE": false }, call: (repo) => repo.getNonCreditChecks() },
  { name: "setNonCreditCheck", path: "/non-credit-checks", method: "PUT", body: { ruleId: "FAKE-RULE", done: false }, call: (repo) => repo.setNonCreditCheck("FAKE-RULE", false) },
  { name: "clearAll", path: "/data", method: "DELETE", call: (repo) => repo.clearAll() },
];

describe("API 저장소 요청", () => {
  it.each(scenarios)("$name 요청 경로·메서드·본문·쿠키·캐시 설정", async (scenario) => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(scenario.response === undefined
      ? new Response(null, { status: 204 }) : Response.json(scenario.response));
    expect(await scenario.call(createApiRepository(fetchFn))).toEqual(scenario.expected);
    expect(fetchFn).toHaveBeenCalledExactlyOnceWith(`/api/me${scenario.path}`, {
      method: scenario.method, credentials: "same-origin", cache: "no-store",
      ...(scenario.body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(scenario.body) }),
    });
  });

  it("프로필·로드맵·대표가 없는 응답을 보존한다", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async (input) => String(input).endsWith("/roadmaps")
      ? Response.json({ roadmaps: [], primaryRoadmapId: null }) : Response.json(null));
    const repo = createApiRepository(fetchFn);
    expect(await repo.getProfile()).toBeNull();
    expect(await repo.getRoadmap("missing")).toBeNull();
    expect(await repo.listRoadmaps()).toEqual([]);
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
  });

  it("기본 fetch도 생성 시 선택한다", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json(null));
    vi.stubGlobal("fetch", fetchFn);
    try { expect(await createApiRepository().getProfile()).toBeNull(); }
    finally { vi.unstubAllGlobals(); }
    expect(fetchFn).toHaveBeenCalledOnce();
  });
});

describe("API 저장소 오류", () => {
  it.each([
    [400, "invalid"], [401, "unauthorized"], [404, "not_found"], [409, "limit"], [413, "quota"], [503, "unavailable"],
  ] as const)("HTTP %s의 %s를 같은 저장소 오류로 변환한다", async (status, code) => {
    for (const scenario of scenarios) {
      const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ code, error: "비공개 오류 원문" }, { status }));
      await expect(scenario.call(createApiRepository(fetchFn))).rejects.toEqual(new RoadmapStorageError(code));
    }
  });

  it.each([
    ["빈 본문", null],
    ["코드 없는 JSON", JSON.stringify({ error: "비공개 원문" })],
    ["알 수 없는 코드", JSON.stringify({ code: "unknown" })],
    ["JSON이 아닌 본문", "not JSON"],
  ])("HTTP 401의 %s도 unauthorized로 변환한다", async (_name, body) => {
    for (const scenario of scenarios) {
      const repo = createApiRepository(async () => new Response(body, { status: 401 }));
      await expect(scenario.call(repo)).rejects.toEqual(new RoadmapStorageError("unauthorized"));
    }
  });

  it.each([403, 500])("HTTP %s의 알 수 없는 오류는 unavailable이다", async (status) => {
    const repo = createApiRepository(async () => Response.json({ code: "unknown", error: "비공개 원문" }, { status }));
    await expect(repo.getProfile()).rejects.toEqual(new RoadmapStorageError("unavailable"));
  });

  it("모든 메서드의 네트워크 오류를 unavailable로 바꾼다", async () => {
    for (const scenario of scenarios) {
      const repo = createApiRepository(async () => { throw new Error("비공개 통신 오류"); });
      await expect(scenario.call(repo)).rejects.toEqual(new RoadmapStorageError("unavailable"));
    }
  });

  it("JSON이 아닌 성공·실패 응답과 응답 읽기 오류는 unavailable이다", async () => {
    for (const status of [200, 503]) {
      const repo = createApiRepository(async () => new Response("not JSON", { status }));
      await expect(repo.getProfile()).rejects.toEqual(new RoadmapStorageError("unavailable"));
    }
    const response = Response.json(null);
    vi.spyOn(response, "json").mockRejectedValue(new Error("끊긴 응답"));
    await expect(createApiRepository(async () => response).getProfile()).rejects.toEqual(new RoadmapStorageError("unavailable"));
  });

  it.each(scenarios.filter((scenario) => scenario.method === "GET"))("$name: 깨진 성공 응답은 invalid다", async (scenario) => {
    const repo = createApiRepository(async () => Response.json({ broken: "bad" }));
    await expect(scenario.call(repo)).rejects.toEqual(new RoadmapStorageError("invalid"));
  });
});

function deferredResponse() {
  let resolve!: (response: Response) => void;
  let reject!: (cause: Error) => void;
  const promise = new Promise<Response>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
}

describe("로드맵 ID별 저장 순서", () => {
  it("늦은 PUT 뒤에 DELETE를 보내고 그 뒤 PUT도 DELETE가 끝나야 보낸다", async () => {
    const putResponse = deferredResponse();
    const deleteResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(putResponse.promise)
      .mockReturnValueOnce(deleteResponse.promise).mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const saving = repo.saveRoadmap(roadmap);
    const deleting = repo.deleteRoadmap(roadmap.id);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(fetchFn.mock.calls[0][1]?.method).toBe("PUT");
    putResponse.resolve(new Response(null, { status: 204 }));
    await expect(saving).resolves.toBeUndefined();
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    expect(fetchFn.mock.calls[1][1]?.method).toBe("DELETE");
    const nextSave = repo.saveRoadmap(roadmap);
    // 앞 PUT이 끝나도 진행 중인 DELETE의 대기열은 지워지지 않는다.
    await Promise.resolve();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    deleteResponse.resolve(new Response(null, { status: 204 }));
    await expect(deleting).resolves.toBeUndefined();
    await expect(nextSave).resolves.toBeUndefined();
    expect(fetchFn.mock.calls.map(([input, init]) => [input, init?.method])).toEqual([
      [`/api/me${path}`, "PUT"], [`/api/me${path}`, "DELETE"], [`/api/me${path}`, "PUT"],
    ]);
  });

  it("늦은 DELETE 직후 저장하면 DELETE 다음에 PUT을 보낸다", async () => {
    const deleteResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(deleteResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const deleting = repo.deleteRoadmap(roadmap.id);
    const saving = repo.saveRoadmap(roadmap);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(fetchFn.mock.calls[0][1]?.method).toBe("DELETE");
    deleteResponse.resolve(new Response(null, { status: 204 }));
    await expect(deleting).resolves.toBeUndefined();
    await expect(saving).resolves.toBeUndefined();
    expect(fetchFn.mock.calls.map(([, init]) => init?.method)).toEqual(["DELETE", "PUT"]);
  });

  it.each(["서버 오류", "통신 오류"])("앞 PUT의 %s와 관계없이 DELETE는 성공한다", async (failure) => {
    const putResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(putResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const saving = repo.saveRoadmap(roadmap);
    const saveRejection = expect(saving).rejects.toEqual(new RoadmapStorageError("unavailable"));
    const deleting = repo.deleteRoadmap(roadmap.id);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    if (failure === "서버 오류") putResponse.resolve(Response.json({ code: "unavailable" }, { status: 503 }));
    else putResponse.reject(new Error("offline"));
    await saveRejection;
    await expect(deleting).resolves.toBeUndefined();
    expect(fetchFn.mock.calls.map(([, init]) => init?.method)).toEqual(["PUT", "DELETE"]);
  });

  it("DELETE는 자기 오류를 돌려주고 뒤 PUT은 성공한다", async () => {
    const deleteResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(deleteResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const deleting = repo.deleteRoadmap(roadmap.id);
    const deleteRejection = expect(deleting).rejects.toEqual(new RoadmapStorageError("unauthorized"));
    const saving = repo.saveRoadmap(roadmap);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    deleteResponse.resolve(new Response(null, { status: 401 }));
    await deleteRejection;
    await expect(saving).resolves.toBeUndefined();
    expect(fetchFn.mock.calls.map(([, init]) => init?.method)).toEqual(["DELETE", "PUT"]);
  });

  it.each(["PUT", "DELETE"])("다른 ID의 삭제·저장은 늦은 %s를 기다리지 않는다", async (method) => {
    const firstResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(firstResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const first = method === "PUT" ? repo.saveRoadmap(roadmap) : repo.deleteRoadmap(roadmap.id);
    const other = method === "PUT" ? repo.deleteRoadmap("other-id") : repo.saveRoadmap({ ...roadmap, id: "other-id" });
    await expect(other).resolves.toBeUndefined();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[1][0]).toBe("/api/me/roadmaps/other-id");
    expect(fetchFn.mock.calls[1][1]?.method).toBe(method === "PUT" ? "DELETE" : "PUT");
    firstResponse.resolve(new Response(null, { status: 204 }));
    await expect(first).resolves.toBeUndefined();
  });

  it("같은 ID의 두 번째 요청은 첫 번째 저장이 끝나야 보낸다", async () => {
    const firstResponse = deferredResponse();
    const secondResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(firstResponse.promise).mockReturnValueOnce(secondResponse.promise);
    const repo = createApiRepository(fetchFn);
    const first = repo.saveRoadmap({ ...roadmap, name: "첫 저장" });
    const second = repo.saveRoadmap({ ...roadmap, name: "뒤 저장" });
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]?.body)).name).toBe("첫 저장");
    firstResponse.resolve(new Response(null, { status: 204 }));
    await first;
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetchFn.mock.calls[1][1]?.body)).name).toBe("뒤 저장");
    secondResponse.resolve(new Response(null, { status: 204 }));
    await second;
    fetchFn.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await repo.saveRoadmap(roadmap);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it.each(["서버 오류", "통신 오류"])("앞 저장의 %s가 뒤 저장을 실패시키지 않는다", async (failure) => {
    const firstResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(firstResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const first = repo.saveRoadmap(roadmap);
    const firstRejection = expect(first).rejects.toEqual(new RoadmapStorageError("unavailable"));
    const second = repo.saveRoadmap({ ...roadmap, name: "뒤 저장" });
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    if (failure === "서버 오류") firstResponse.resolve(Response.json({ code: "unavailable" }, { status: 503 }));
    else firstResponse.reject(new Error("offline"));
    await firstRejection;
    await expect(second).resolves.toBeUndefined();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("다른 ID는 앞 저장을 기다리지 않고 보낸다", async () => {
    const firstResponse = deferredResponse();
    const fetchFn = vi.fn<typeof fetch>().mockReturnValueOnce(firstResponse.promise)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const repo = createApiRepository(fetchFn);
    const first = repo.saveRoadmap(roadmap);
    const other = repo.saveRoadmap({ ...roadmap, id: "other-id" });
    await expect(other).resolves.toBeUndefined();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[1][0]).toBe("/api/me/roadmaps/other-id");
    firstResponse.resolve(new Response(null, { status: 204 }));
    await first;
  });
});
