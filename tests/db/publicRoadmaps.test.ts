import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRepository, type MemoryStore } from "@/lib/db/memoryRepository";
import { createPublicMemoryRepository, createPublicMemoryState } from "@/lib/db/publicMemory";
import { createPublicSupabaseRepository } from "@/lib/db/publicSupabase";
import { publicRoadmapItemSchema, publicRoadmapSchema, publicRoadmapSummarySchema } from "@/lib/db/publicRoadmaps";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { MAX_ROADMAPS } from "@/lib/roadmap/limits";
import { roadmapSchema, type Roadmap } from "@/lib/roadmap/schema";

const owner = "PRIVATE_OWNER_MARKER";
const uuid = "00000000-0000-4000-8000-000000000010";
const timestamp = "2026-12-15T00:00:00.000Z";
function roadmap(id = uuid): Roadmap {
  return roadmapSchema.parse({
    id, name: "PRIVATE_TITLE_MARKER", track1Id: "FAKE-T01", track2Id: "FAKE-T02", career: "Fake Dev %_", showSeasonal: true, isPublic: true,
    createdAt: timestamp, updatedAt: timestamp, fiveYearPlan: Array.from({ length: 5 }, () => ({ chips: [], text: "PRIVATE_PLAN_MARKER" })),
    items: [
      { id: "PRIVATE_ITEM_MARKER", term: "1-1", kind: "course", courseCode: "FAKE-C01", courseName: "가짜 교과", trackId: "FAKE-T01", credits: 3, completed: true, memo: "PRIVATE_MEMO_MARKER" },
      { id: "fake-other", term: "1-1", kind: "otherCourse", name: "가짜 기타 교과", credits: 98.7, completed: true },
      { id: "fake-program", term: "2-1", kind: "extracurricular", name: "가짜 비교과", programId: "FAKE-P01" },
      { id: "fake-academic", term: "2-1", kind: "academic", name: "가짜 학사", mdId: "FAKE-M01" },
      { id: "fake-external", term: "2-1", kind: "external", name: "가짜 외부 활동", category: "기타" },
    ],
  });
}
const expectedSummary = { id: uuid, isExample: false, track1Id: "FAKE-T01", track2Id: "FAKE-T02", career: "Fake Dev %_", termCount: 2, importCount: 0 };
const expectedDetail = { ...expectedSummary, showSeasonal: true, items: [
  { term: "1-1", kind: "course", name: "가짜 교과", courseCode: "FAKE-C01", trackId: "FAKE-T01" },
  { term: "1-1", kind: "otherCourse", name: "가짜 기타 교과" },
  { term: "2-1", kind: "extracurricular", name: "가짜 비교과", programId: "FAKE-P01" },
  { term: "2-1", kind: "academic", name: "가짜 학사", mdId: "FAKE-M01" },
  { term: "2-1", kind: "external", name: "가짜 외부 활동", category: "기타" },
] };
const rpcSummary = { id: uuid, is_example: false, track1_id: "FAKE-T01", track2_id: "FAKE-T02", career: "Fake Dev %_", term_count: 2, import_count: 0 };
const rpcDetail = { ...rpcSummary, show_seasonal: true, items: [
  { term: "1-1", kind: "course", name: "가짜 교과", course_code: "FAKE-C01", track_id: "FAKE-T01", program_id: null, md_id: null, category: null },
  { term: "1-1", kind: "otherCourse", name: "가짜 기타 교과", course_code: null, track_id: null, program_id: null, md_id: null, category: null },
  { term: "2-1", kind: "extracurricular", name: "가짜 비교과", course_code: null, track_id: null, program_id: "FAKE-P01", md_id: null, category: null },
  { term: "2-1", kind: "academic", name: "가짜 학사", course_code: null, track_id: null, program_id: null, md_id: "FAKE-M01", category: null },
  { term: "2-1", kind: "external", name: "가짜 외부 활동", course_code: null, track_id: null, program_id: null, md_id: null, category: "기타" },
] };

function memory() {
  const store: MemoryStore = new Map();
  const state = createPublicMemoryState();
  state.examples = Promise.resolve([]);
  return { store, state, repo: createPublicMemoryRepository(null, { store, state }), privateRepo: createMemoryRepository(owner, { store }) };
}
function fakeSupabase() {
  const requests: { name: string; args: Record<string, unknown> }[] = [];
  const state: { respond: (name: string, args: Record<string, unknown>) => unknown; fail: boolean; reject: boolean } = {
    respond: () => null, fail: false, reject: false,
  };
  const fetchFn: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    expect(url.pathname).toContain("/rest/v1/rpc/");
    expect(init?.method).toBe("POST");
    const name = url.pathname.split("/").at(-1)!;
    const args = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requests.push({ name, args });
    if (state.reject) throw new Error("PRIVATE_DB_MARKER");
    return state.fail ? Response.json({ code: "FAKE_ERROR", message: "PRIVATE_DB_MARKER", details: "PRIVATE_DB_MARKER" }, { status: 400 })
      : Response.json(state.respond(name, args));
  };
  const client = createClient("https://fake-project.supabase.co", "fake-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: fetchFn }, db: { retry: false },
  });
  return { state, requests, repo: createPublicSupabaseRepository(client) };
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("공개 메모리 저장소", () => {
  it("전공 학점을 셀 트랙은 비공개 원본에만 남긴다", async () => {
    const db = memory();
    const saved = roadmap();
    if (saved.items[0].kind !== "course") throw new Error("가짜 교과 필요");
    saved.items[0].countsFor = "track2";
    await db.privateRepo.saveRoadmap(saved);
    const detail = await db.repo.get(uuid);
    expect(detail).toEqual(expectedDetail);
    expect(JSON.stringify(detail)).not.toMatch(/countsFor|counts_for/);
    expect((await db.privateRepo.getRoadmap(uuid))?.items[0]).toHaveProperty("countsFor", "track2");
  });
  it("허용된 열만 골라 모든 종류를 반환하고 원본을 유지한다", async () => {
    const db = memory(); const saved = roadmap(); await db.privateRepo.saveRoadmap(saved);
    const detail = await db.repo.get(uuid); const list = await db.repo.list({});
    expect(detail).toEqual(expectedDetail); expect(list).toEqual({ roadmaps: [expectedSummary], total: 1 });
    const json = JSON.stringify([detail, list]);
    for (const secret of ["PRIVATE_", "completed", "done", "memo", "fiveYearPlan", "ownerId", "credits", "98.7", "createdAt", "updatedAt", "isPublic"]) expect(json).not.toContain(secret);
    expect(await db.privateRepo.getRoadmap(uuid)).toEqual(saved);
    detail!.items.length = 0;
    expect(await db.repo.get(uuid)).toEqual(expectedDetail);
  });
  it("비공개·숨김·빈 항목·없는 로드맵은 목록과 보기에서 모두 제외한다", async () => {
    const db = memory();
    for (const id of ["private", "hidden", "empty"]) {
      const saved = roadmap(id); if (id === "private") saved.isPublic = false; if (id === "empty") saved.items = [];
      await db.privateRepo.saveRoadmap(saved);
    }
    db.state.hiddenIds.add("hidden");
    expect(await db.repo.list({})).toEqual({ roadmaps: [], total: 0 });
    for (const id of ["private", "hidden", "empty", "missing"]) expect(await db.repo.get(id)).toBeNull();
  });
  it("트랙 순서는 무관하고 같은 트랙 두 칸과 빈 조건도 SQL과 같다", async () => {
    const db = memory(); await db.privateRepo.saveRoadmap(roadmap());
    for (const filter of [{ trackA: "FAKE-T01", trackB: "FAKE-T02" }, { trackA: "FAKE-T02", trackB: "FAKE-T01" },
      { trackA: "FAKE-T02" }, { trackB: "FAKE-T01" }, { trackA: "FAKE-T01", trackB: "FAKE-T01" }, { trackA: "", trackB: "", career: "" }]) {
      expect((await db.repo.list(filter)).total).toBe(1);
    }
    expect((await db.repo.list({ trackB: "FAKE-MISSING" })).total).toBe(0);
  });
  it("대소문자를 무시하고 %와 _를 글자 그대로 검색한다", async () => {
    const db = memory(); await db.privateRepo.saveRoadmap(roadmap());
    await db.privateRepo.saveRoadmap({ ...roadmap("plain"), career: "Fake Developer" });
    expect((await db.repo.list({ career: "dEv" })).total).toBe(2);
    for (const career of ["%", "_", "%_"]) expect((await db.repo.list({ career })).roadmaps.map((r) => r.id)).toEqual([uuid]);
  });
  it("가져간 수 → 수정 시각 → ID 순이며 20·21 경계와 페이지 상한이 같다", async () => {
    const db = memory();
    // 학생별 저장 상한 안에서 여러 학생의 공개 목록을 구성한다.
    const ownerRepo = (index: number) => createMemoryRepository(`${owner}-${Math.floor(index / MAX_ROADMAPS)}`, { store: db.store });
    for (let index = 59; index >= 0; index--) await ownerRepo(index).saveRoadmap(roadmap(`fake-${String(index).padStart(3, "0")}`));
    await ownerRepo(40).saveRoadmap({ ...roadmap("fake-040"), updatedAt: "2026-12-16T00:00:00.000Z" });
    await db.repo.recordImport("fake-050");
    const first = await db.repo.list({}); const next = await db.repo.list({ offset: 20 });
    expect(first.roadmaps).toHaveLength(20); expect(next.roadmaps).toHaveLength(20); expect(first.total).toBe(60);
    expect(first.roadmaps.slice(0, 3).map((r) => r.id)).toEqual(["fake-050", "fake-040", "fake-000"]);
    expect(first.roadmaps.at(-1)?.id).toBe("fake-017"); expect(next.roadmaps[0].id).toBe("fake-018");
    expect((await db.repo.list({ limit: 999 })).roadmaps).toHaveLength(50);
    expect((await db.repo.list({ limit: -1, offset: -3 })).roadmaps).toHaveLength(1);
    expect(await db.repo.list({ offset: 99999 })).toEqual({ roadmaps: [], total: 60 });
  });
  it("내 것 가져오기는 안 세고 익명·다른 계정은 세며 시각과 원본은 바뀌지 않는다", async () => {
    const db = memory(); await db.privateRepo.saveRoadmap(roadmap());
    await createPublicMemoryRepository(owner, db).recordImport(uuid);
    expect((await db.repo.get(uuid))?.importCount).toBe(0);
    await Promise.all([db.repo.recordImport(uuid), createPublicMemoryRepository("other", db).recordImport(uuid)]);
    expect((await createPublicMemoryRepository(null, db).get(uuid))?.importCount).toBe(2);
    expect(await db.privateRepo.getRoadmap(uuid)).toEqual(roadmap());
    await db.privateRepo.saveRoadmap({ ...roadmap(), isPublic: false });
    await db.repo.recordImport(uuid); await db.repo.recordImport("missing");
    expect(db.state.importCounts.get(uuid)).toBe(2);
  });
  it("신고는 이유별 횟수만 저장하고 자동으로 숨기지 않는다", async () => {
    const db = memory(); await db.privateRepo.saveRoadmap(roadmap());
    for (const reason of ["privacy", "privacy", "spam"] as const) await db.repo.report(uuid, reason);
    expect(db.state.reports.get(uuid)).toEqual(new Map([["privacy", 2], ["spam", 1]]));
    expect((await db.repo.list({})).total).toBe(1);
    db.state.hiddenIds.add(uuid); await db.repo.report(uuid, "abuse"); await db.repo.report("missing", "other");
    expect(db.state.reports.size).toBe(1); expect(db.state.reports.get(uuid)?.has("abuse")).toBe(false);
  });
  it("SQL과 같이 빈 로드맵도 집계·신고 대상이고 비공개·숨김은 아니다", async () => {
    const db = memory(); await db.privateRepo.saveRoadmap({ ...roadmap(), items: [] });
    await db.repo.recordImport(uuid); await db.repo.report(uuid, "other");
    expect(db.state.importCounts.get(uuid)).toBe(1); expect(db.state.reports.get(uuid)?.get("other")).toBe(1);
    db.state.hiddenIds.add(uuid); await db.repo.recordImport(uuid);
    expect(db.state.importCounts.get(uuid)).toBe(1);
  });
  it("예시는 기존 생성 함수와 같은 시드·시각이고 서버 저장소 간 한 번만 생성된다", async () => {
    const { generateDemoData } = await import("@/lib/db/demo/generate");
    const { loadDemoRules } = await import("@/lib/db/demo/loadDevRules");
    const expected = generateDemoData(await loadDemoRules(), { seed: 20261215, now: new Date(timestamp) }).publicRoadmaps;
    const generate = await import("@/lib/db/demo/generate"); const spy = vi.spyOn(generate, "generateDemoData");
    const store: MemoryStore = new Map();
    const a = createPublicMemoryRepository(null, { store }); const b = createPublicMemoryRepository(null, { store });
    const [first, second] = await Promise.all([a.list({ type: "example" }), b.list({ type: "example" })]);
    expect(spy).toHaveBeenCalledTimes(1); expect(first).toEqual(second); expect(first.total).toBe(expected.length);
    const source = expected.find((e) => e.roadmap.id === first.roadmaps[0].id)!;
    expect(first.roadmaps[0].importCount).toBe(source.copyCount); expect(first.roadmaps[0].id).toMatch(/^demo-20261215-\d+$/);
    await a.recordImport(source.roadmap.id); expect((await b.get(source.roadmap.id))?.importCount).toBe(source.copyCount + 1);
    expect((await a.list({ type: "student" })).total).toBe(0);
  });
  it("production에서는 예시 모듈을 호출하지 않는다", async () => {
    const generate = await import("@/lib/db/demo/generate"); const spy = vi.spyOn(generate, "generateDemoData");
    vi.stubEnv("NODE_ENV", "production");
    expect(await createPublicMemoryRepository(null, { store: new Map() }).list({})).toEqual({ roadmaps: [], total: 0 });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("공개 Supabase 저장소와 스키마", () => {
  it("메모리와 같은 공개 형식으로 RPC 결과를 변환한다", async () => {
    const db = fakeSupabase(); db.state.respond = (name) => name === "list_public_roadmaps" ? [{ ...rpcSummary, total_count: 1 }] : rpcDetail;
    const mem = memory(); await mem.privateRepo.saveRoadmap(roadmap());
    expect(await db.repo.list({})).toEqual(await mem.repo.list({})); expect(await db.repo.get(uuid)).toEqual(await mem.repo.get(uuid));
    expect(await db.repo.get(uuid)).toEqual(expectedDetail);
  });
  it("함수 이름·인자·빈 조건·상한을 SQL 계약 그대로 보낸다", async () => {
    const db = fakeSupabase(); db.state.respond = (name) => name === "list_public_roadmaps" ? [] : null;
    await db.repo.list({ trackA: "", trackB: "FAKE-T02", career: "%_", type: "example", limit: 100, offset: -2 });
    await db.repo.get(uuid); await db.repo.recordImport(uuid); await db.repo.report(uuid, "privacy");
    expect(db.requests).toEqual([
      { name: "list_public_roadmaps", args: { p_track_a: null, p_track_b: "FAKE-T02", p_career: "%_", p_example: true, p_limit: 50, p_offset: 0 } },
      { name: "get_public_roadmap", args: { p_id: uuid } }, { name: "record_roadmap_import", args: { p_id: uuid } },
      { name: "report_public_roadmap", args: { p_id: uuid, p_reason: "privacy" } },
    ]);
    await db.repo.list({ type: "student", limit: -5, offset: 50000 });
    expect(db.requests.at(-2)?.args).toMatchObject({ p_example: false, p_limit: 1, p_offset: 10000 });
    await db.repo.list({}); expect(db.requests.at(-1)?.args).toMatchObject({ p_example: null, p_career: null, p_limit: 20, p_offset: 0 });
  });
  it("빈 페이지에서도 전체 수를 보존하고 null은 없는 로드맵으로 돌려준다", async () => {
    const db = fakeSupabase(); db.state.respond = (name, args) => name === "get_public_roadmap" ? null : args.p_offset === 0 ? [{ ...rpcSummary, total_count: 21 }] : [];
    expect(await db.repo.list({ offset: 40 })).toEqual({ roadmaps: [], total: 21 }); expect(await db.repo.get(uuid)).toBeNull();
    expect(db.requests.slice(0, 2).map((r) => r.args.p_offset)).toEqual([40, 0]);
  });
  it("UUID 아닌 예시 ID는 DB에 묻지 않고 null 또는 아무 일 없음이다", async () => {
    const db = fakeSupabase();
    for (const id of ["demo-20261215-100", "missing", ""]) {
      expect(await db.repo.get(id)).toBeNull(); await db.repo.recordImport(id); await db.repo.report(id, "other");
    }
    expect(db.requests).toEqual([]);
  });
  it.each(["error", "reject"])("DB %s 원문을 응답과 로그에 노출하지 않는다", async (failure) => {
    const db = fakeSupabase(); db.state.fail = failure === "error"; db.state.reject = failure === "reject";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const call of [() => db.repo.list({}), () => db.repo.get(uuid), () => db.repo.recordImport(uuid), () => db.repo.report(uuid, "spam")]) {
      await expect(call()).rejects.toEqual(new RoadmapStorageError("unavailable"));
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE_DB_MARKER");
  });
  it("알 수 없는 RPC 열과 잘못된 항목을 거절한다", async () => {
    const db = fakeSupabase();
    for (const detail of [{ ...rpcDetail, owner_id: owner }, { ...rpcDetail, items: [{ ...rpcDetail.items[0], memo: "PRIVATE_MEMO_MARKER" }] },
      { ...rpcDetail, items: [{ ...rpcDetail.items[0], course_code: null }] }, { ...rpcDetail, career: "x".repeat(101) }]) {
      db.state.respond = () => detail; await expect(db.repo.get(uuid)).rejects.toEqual(new RoadmapStorageError("unavailable"));
    }
    db.state.respond = () => [{ ...rpcSummary, total_count: 1, name: "PRIVATE_TITLE_MARKER" }];
    await expect(db.repo.list({})).rejects.toEqual(new RoadmapStorageError("unavailable"));
  });
  it("공개 스키마는 비공개 필드가 섞이면 제거하지 않고 실패한다", () => {
    expect(publicRoadmapSchema.safeParse(expectedDetail).success).toBe(true);
    expect(publicRoadmapSummarySchema.safeParse({ ...expectedSummary, name: "private" }).success).toBe(false);
    for (const extra of [{ completed: true }, { memo: "private" }, { credits: 3 }, { id: "private" }]) {
      expect(publicRoadmapItemSchema.safeParse({ ...expectedDetail.items[0], ...extra }).success).toBe(false);
    }
    expect(publicRoadmapSchema.safeParse({ ...expectedDetail, fiveYearPlan: [] }).success).toBe(false);
  });
});
