import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSupabaseRepository } from "@/lib/db/supabaseRepository";
import { createLocalRepository } from "@/lib/roadmap/localRepository";
import { createMemoryRepository, type MemoryStore } from "@/lib/db/memoryRepository";
import { roadmapToRows } from "@/lib/db/rowMapping";
import { MAX_ROADMAPS, MAX_ROADMAP_ITEMS } from "@/lib/roadmap/limits";
import { addItem, createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import type { Profile, Roadmap } from "@/lib/roadmap/schema";

type Row = Record<string, unknown>;
type RequestLog = { table: string; method: string; url: URL; body: Row | Row[] | null; headers: Headers };
const studentId = "00000000-0000-4000-8000-000000000001";
const otherId = "00000000-0000-4000-8000-000000000002";

// 실제 SDK의 HTTP 요청을 테이블별 배열에 적용한다. RLS 검증을 대신하지 않는다.
function fakeSupabase(ownerId = studentId, tables: Record<string, Row[]> = {}) {
  const requests: RequestLog[] = [];
  const state: { now: string; fail: (request: RequestLog) => boolean; reject: boolean } = {
    now: "2030-01-01T00:00:00.000Z",
    fail: () => false,
    reject: false,
  };
  const fetchFn: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const name = url.pathname.split("/").at(-1)!;
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) as Row | Row[] : null;
    const headers = new Headers(init?.headers);
    const request = { table: name, method, url, body, headers };
    requests.push(request);
    if (state.reject) throw new Error("가짜 통신 오류: 비공개 행 내용");
    const fail = (code: string) => new Response(JSON.stringify({ code, message: "비공개 행 내용", details: "비공개 상세", hint: "비공개 힌트" }), { status: 400 });
    if (state.fail(request)) return fail("FAKE_FAILURE");
    const rows = tables[name] ??= [];
    const matches = (row: Row) => [...url.searchParams].every(([key, filter]) => {
      if (["select", "order", "on_conflict", "columns", "offset", "limit"].includes(key)) return true;
      if (filter.startsWith("eq.")) return String(row[key]) === filter.slice(3);
      if (filter.startsWith("in.(")) return filter.slice(4, -1).split(",").includes(String(row[key]));
      throw new Error(`가짜에서 지원하지 않는 필터: ${filter}`);
    });
    const selected = rows.filter(matches);
    if (method === "GET") {
      const order = url.searchParams.get("order")?.split(",") ?? [];
      selected.sort((a, b) => {
        for (const term of order) {
          const [column, direction] = term.split(".");
          const left = a[column], right = b[column];
          const result = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
          if (result) return direction === "desc" ? -result : result;
        }
        return 0;
      });
      const columns = url.searchParams.get("select");
      // Supabase 기본 응답 상한처럼 한 번에 최대 1,000줄만 돌려준다.
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 1000), 1000);
      const result = selected.slice(offset, offset + limit).map((row) => !columns || columns === "*" ? row : Object.fromEntries(columns.split(",").map((key) => [key, row[key]])));
      return new Response(JSON.stringify(result), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (name === "roadmaps" && headers.get("prefer")?.includes("resolution=")) throw new Error("roadmaps upsert 금지");
    if (name === "roadmaps" && body && !Array.isArray(body)) {
      const allowed = ["name", "track1_id", "track2_id", "career", "show_seasonal", "is_public", "is_main", ...(method === "POST" ? ["id"] : [])];
      if (Object.keys(body).some((key) => !allowed.includes(key))) return fail("42501");
      if (body.is_main && rows.some((row) => row.owner_id === ownerId && row.is_main && !selected.includes(row))) return fail("23505");
    }
    if (method === "POST") {
      for (const value of Array.isArray(body) ? body : [body]) {
        const defaults = name === "roadmaps" ? { is_main: false, is_hidden: false, import_count: 0 } : {};
        const row: Row = { ...defaults, owner_id: ownerId, created_at: state.now, updated_at: state.now, ...value };
        const keys = url.searchParams.get("on_conflict")?.split(",")
          ?? (name === "profiles" ? ["owner_id"] : name === "non_credit_checks" ? ["owner_id", "requirement_id"] : name === "five_year_plans" ? ["roadmap_id"] : ["id"]);
        const existing = rows.find((existing) => keys.every((key) => existing[key] === row[key]));
        if (existing) {
          if (!headers.get("prefer")?.includes("resolution=merge-duplicates")) return fail("23505");
          Object.assign(existing, structuredClone(value), { updated_at: state.now });
        } else rows.push(structuredClone(row));
      }
    } else if (method === "PATCH") {
      for (const row of selected) Object.assign(row, structuredClone(body), { updated_at: state.now });
    } else if (method === "DELETE") {
      tables[name] = rows.filter((row) => !selected.includes(row));
      if (name === "roadmaps") {
        for (const child of ["roadmap_items", "five_year_plans"]) {
          tables[child] = (tables[child] ?? []).filter((row) => !selected.some((parent) => parent.id === row.roadmap_id));
        }
      }
    } else throw new Error(`가짜에서 지원하지 않는 메서드: ${method}`);
    return new Response(null, { status: 204 });
  };
  const client = createClient("https://fake-project.supabase.co", "fake-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: fetchFn }, db: { retry: false },
  });
  return { client, state, requests, tables, repo: createSupabaseRepository(client, ownerId) };
}

const firstId = "00000000-0000-4000-8000-000000000010";
const itemId = "00000000-0000-4000-8000-000000000011";
const fixedNow = () => new Date("2026-12-02T00:00:00.000Z");
const profile = (): Profile => ({ admissionYear: 2025, dayNight: "주간", currentYear: 1, currentSemester: 1 });
const roadmap = (id = firstId, date = "2026-01-01T00:00:00.000Z") => createRoadmap(
  { name: `가짜 ${id.slice(-6)}`, track1Id: "FAKE-T01", track2Id: null, career: "" }, { id, now: new Date(date) },
);
const itemRoadmap = () => {
  const result = addItem(roadmap(), { kind: "otherCourse", id: itemId, term: "1-1", name: "가짜 교과", credits: 1 }, { now: fixedNow() });
  if (!result.ok) throw new Error("unexpected duplicate");
  return { ...result.roadmap, createdAt: result.roadmap.updatedAt };
};

const limitId = (index: number) => `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const roadmapWithItems = (count: number, index = 0): Roadmap => ({
  ...roadmap(limitId(index)),
  items: Array.from({ length: count }, (_, position) => ({
    id: `20000000-0000-4000-8000-${String(index * 10000 + position).padStart(12, "0")}`,
    kind: "external", category: "기타", term: "1-1", name: `가짜 활동 ${position}`, completed: false,
  })),
});

function seedTables(roadmaps: Roadmap[]): Record<string, Row[]> {
  const tables: Record<string, Row[]> = { roadmaps: [], roadmap_items: [], five_year_plans: [], profiles: [], non_credit_checks: [] };
  for (const [index, saved] of roadmaps.entries()) {
    const { header, items, plan } = roadmapToRows(saved);
    tables.roadmaps.push({ ...header, owner_id: studentId, is_main: index === 0, created_at: saved.createdAt, updated_at: saved.updatedAt });
    tables.roadmap_items.push(...items.map((item) => ({ ...item, owner_id: studentId })));
    tables.five_year_plans.push({ ...plan, owner_id: studentId });
  }
  return tables;
}

afterEach(() => { vi.restoreAllMocks(); });

describe("Supabase 저장소 고유 동작", () => {
  it("공유 과목 선택을 쓰고 새 저장소의 단건·목록 조회에서도 보존한다", async () => {
    const db = fakeSupabase();
    const saved: Roadmap = { ...roadmap(), track2Id: "FAKE-T02", items: [{
      id: itemId, kind: "course", term: "1-1", courseCode: "FAKE-C", courseName: "가짜 공통", credits: 3,
      trackId: "FAKE-T01", completed: false,
    }] };
    await db.repo.saveRoadmap(saved);
    expect(db.tables.roadmap_items[0].counts_for).toBeNull();
    for (const countsFor of ["track2", "track1"] as const) {
      const next = { ...saved, items: [{ ...saved.items[0], countsFor }] };
      await db.repo.saveRoadmap(next);
      expect(db.tables.roadmap_items[0].counts_for).toBe(countsFor);
      const reloaded = createSupabaseRepository(db.client, studentId);
      expect((await reloaded.getRoadmap(saved.id))?.items).toEqual(next.items);
      expect((await reloaded.listRoadmaps())[0].items).toEqual(next.items);
    }
    const reads = db.requests.filter((request) => request.table === "roadmap_items" && request.url.searchParams.get("select")?.includes("counts_for"));
    expect(reads).toHaveLength(4);
    for (const request of reads) expect(request.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
  });
  it("UUID가 아닌 조회·삭제 ID는 DB 오류 없이 없는 로드맵으로 처리한다", async () => {
    const db = fakeSupabase();
    expect(await db.repo.getRoadmap("missing")).toBeNull();
    await db.repo.deleteRoadmap("missing");
    await expect(db.repo.setPrimaryRoadmap("missing")).rejects.toEqual(new RoadmapStorageError("not_found"));
    expect(db.requests).toEqual([]);
  });
  it("DB가 시각을 정하고 공개 설정을 보존하며 roadmaps에 금지 열·upsert를 보내지 않는다", async () => {
    const db = fakeSupabase();
    const saved = { ...itemRoadmap(), isPublic: true };
    await db.repo.saveRoadmap(saved);
    expect(await db.repo.getRoadmap(saved.id)).toEqual({ ...saved, createdAt: db.state.now, updatedAt: db.state.now });
    db.state.now = "2030-02-01T00:00:00.000Z";
    await db.repo.saveRoadmap({ ...saved, name: "수정" });
    expect((await db.repo.getRoadmap(saved.id))?.updatedAt).toBe(db.state.now);
    for (const request of db.requests) {
      if (request.method !== "POST") expect(request.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
      if (request.table === "roadmaps") expect(request.headers.get("prefer") ?? "").not.toContain("resolution=");
      if (request.table === "roadmaps" && request.body) {
        for (const column of ["is_hidden", "import_count", "owner_id", "created_at", "updated_at", ...(request.method === "PATCH" ? ["id"] : [])]) {
          expect(request.body).not.toHaveProperty(column);
        }
      }
    }
  });

  it("항목은 ID로 수정·추가한 뒤 삭제하고 position 순서와 종류 변경을 보존한다", async () => {
    const db = fakeSupabase();
    const saved = itemRoadmap();
    const removed = { ...saved.items[0], id: "00000000-0000-4000-8000-000000000012" };
    await db.repo.saveRoadmap({ ...saved, items: [...saved.items, removed] });
    db.requests.length = 0;
    const next = { ...saved, items: [
      { id: "00000000-0000-4000-8000-000000000013", kind: "academic" as const, term: "2-1" as const, name: "가짜 학사", completed: false },
      { ...saved.items[0], kind: "external" as const, name: "가짜 외부", category: "기타" as const },
    ] };
    await db.repo.saveRoadmap(next);
    expect((await db.repo.getRoadmap(saved.id))?.items).toEqual(next.items.map(({ ...item }) => {
      if (item.kind === "external") return { id: item.id, kind: item.kind, term: item.term, name: item.name, category: item.category, completed: item.completed };
      return item;
    }));
    const writes = db.requests.filter((request) => request.table === "roadmap_items" && request.method !== "GET");
    expect(writes.map((request) => request.method)).toEqual(["POST", "DELETE"]);
    expect(writes[0].headers.get("prefer")).toContain("resolution=merge-duplicates");
    expect(writes[0].url.searchParams.get("on_conflict")).toBe("id");
    expect(writes[0].body).toHaveLength(2);
    expect(writes[1].url.searchParams.get("id")).toBe(`in.(${removed.id})`);
    expect(db.tables.roadmap_items).toHaveLength(2);
  });

  it.each(["추가", "수정"])("항목 %s upsert 중 실패하면 기존 항목을 삭제하지 않고 코드만 기록한다", async (operation) => {
    const db = fakeSupabase();
    const saved = itemRoadmap();
    await db.repo.saveRoadmap(saved);
    const before = structuredClone(db.tables.roadmap_items);
    db.requests.length = 0;
    db.state.fail = (request) => request.table === "roadmap_items" && request.method === "POST";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const nextItem = operation === "수정" ? { ...saved.items[0], memo: "변경" } : { ...saved.items[0], id: "00000000-0000-4000-8000-000000000099" };
    await expect(db.repo.saveRoadmap({ ...saved, items: [nextItem] })).rejects.toEqual(new RoadmapStorageError("unavailable"));
    expect(db.tables.roadmap_items).toEqual(before);
    expect(db.requests.some((request) => request.table === "roadmap_items" && request.method === "DELETE")).toBe(false);
    expect(log.mock.calls).toEqual([["FAKE_FAILURE"]]);
  });

  it.each([false, true])("다른 로드맵 항목 ID를 쓰면 머리 줄 쓰기 전 invalid다 (기존 로드맵: %s)", async (existing) => {
    const db = fakeSupabase();
    const saved = itemRoadmap();
    const second = roadmap("00000000-0000-4000-8000-000000000020");
    await db.repo.saveRoadmap(saved);
    if (existing) await db.repo.saveRoadmap(second);
    const before = structuredClone(db.tables);
    db.requests.length = 0;
    await expect(db.repo.saveRoadmap({ ...second, name: "변경 시도", items: saved.items })).rejects.toEqual(new RoadmapStorageError("invalid"));
    expect(db.tables).toEqual(before);
    expect(db.tables.roadmap_items).toHaveLength(1);
    expect((await db.repo.getRoadmap(saved.id))?.items).toEqual(saved.items);
    expect(await db.repo.getRoadmap(second.id)).toEqual(existing ? { ...second, createdAt: db.state.now, updatedAt: db.state.now } : null);
    const check = db.requests[0];
    expect([check.table, check.method]).toEqual(["roadmap_items", "GET"]);
    expect(check.url.searchParams.get("select")).toBe("id,roadmap_id");
    expect(check.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
    expect(check.url.searchParams.get("id")).toBe(`in.(${itemId})`);
    expect(db.requests.every((request) => request.method === "GET")).toBe(true);
  });

  it.each(["계획 쓰기", "항목 조회", "항목 쓰기", "대표 조회"])("새 로드맵의 %s 실패 시 머리 줄·자식 줄을 지우고 기존 목록을 보존한다", async (stage) => {
    const db = fakeSupabase();
    await db.repo.saveRoadmap(roadmap());
    const before = structuredClone(db.tables);
    const previousList = await db.repo.listRoadmaps();
    const saved = { ...itemRoadmap(), id: "00000000-0000-4000-8000-000000000020" };
    db.requests.length = 0;
    db.state.fail = (request) => {
      if (stage === "계획 쓰기") return request.table === "five_year_plans" && request.method === "POST";
      if (stage === "항목 조회") return request.table === "roadmap_items" && request.method === "GET" && request.url.searchParams.get("select") === "id";
      if (stage === "항목 쓰기") return request.table === "roadmap_items" && request.method === "POST";
      return request.table === "roadmaps" && request.method === "GET" && request.url.searchParams.get("select") === "id";
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(db.repo.saveRoadmap(saved)).rejects.toEqual(new RoadmapStorageError("unavailable"));
    expect(db.tables).toEqual(before);
    const insertIndex = db.requests.findIndex((request) => request.table === "roadmaps" && request.method === "POST");
    expect([db.requests[insertIndex + 1].table, db.requests[insertIndex + 1].method]).toEqual(["five_year_plans", "POST"]);
    const cleanup = db.requests.at(-1)!;
    expect([cleanup.table, cleanup.method]).toEqual(["roadmaps", "DELETE"]);
    expect(cleanup.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
    expect(cleanup.url.searchParams.get("id")).toBe(`eq.${saved.id}`);
    expect(log.mock.calls).toEqual([["FAKE_FAILURE"]]);
    db.state.fail = () => false;
    expect(await db.repo.listRoadmaps()).toEqual(previousList);
    expect(await db.repo.getRoadmap(saved.id)).toBeNull();
  });

  it("새 로드맵 항목 쓰기와 정리 삭제가 모두 실패해도 저장 오류를 던지고 코드만 기록한다", async () => {
    const db = fakeSupabase();
    db.state.fail = (request) => (request.table === "roadmap_items" && request.method === "POST")
      || (request.table === "roadmaps" && request.method === "DELETE");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(db.repo.saveRoadmap(itemRoadmap())).rejects.toEqual(new RoadmapStorageError("unavailable"));
    expect(log.mock.calls).toEqual([["FAKE_FAILURE"], ["FAKE_FAILURE"]]);
    expect(db.tables.roadmaps).toHaveLength(1);
    expect(db.tables.five_year_plans).toHaveLength(1);
    expect((await db.repo.listRoadmaps())[0].items).toEqual([]);
  });

  it("후속 단계와 정리 삭제가 모두 실패해도 원래 오류 객체를 그대로 던진다", async () => {
    const db = fakeSupabase();
    const original = new RoadmapStorageError("not_found");
    vi.spyOn(db.repo, "setPrimaryRoadmap").mockRejectedValue(original);
    db.state.fail = (request) => request.table === "roadmaps" && request.method === "DELETE";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(db.repo.saveRoadmap(itemRoadmap())).rejects.toBe(original);
    expect(log.mock.calls).toEqual([["FAKE_FAILURE"]]);
  });

  it("항목이 1개든 50개든 저장 요청 수가 일정하고 항목 upsert는 한 번이다", async () => {
    const counts: number[][] = [];
    for (const count of [1, 50]) {
      const db = fakeSupabase();
      const saved = itemRoadmap();
      const items = Array.from({ length: count }, (_, index) => ({
        ...saved.items[0], id: `00000000-0000-4000-8000-${String(1000 + index).padStart(12, "0")}`,
      }));
      await db.repo.saveRoadmap({ ...saved, items });
      const initialCount = db.requests.length;
      expect(db.requests.filter((request) => request.table === "roadmap_items" && request.method === "POST")).toHaveLength(1);
      expect(db.tables.roadmap_items).toHaveLength(count);
      db.requests.length = 0;
      // 기존 항목을 모두 새 ID로 교체해 일괄 upsert와 일괄 delete를 함께 확인한다.
      const nextItems = items.map((item, index) => ({ ...item, id: `00000000-0000-4000-8000-${String(2000 + index).padStart(12, "0")}` }));
      await db.repo.saveRoadmap({ ...saved, items: nextItems });
      counts.push([initialCount, db.requests.length]);
      const writes = db.requests.filter((request) => request.table === "roadmap_items" && request.method !== "GET");
      expect(writes.map((request) => request.method)).toEqual(["POST", "DELETE"]);
      expect(writes[0].body).toHaveLength(count);
      expect(writes[0].headers.get("prefer")).toContain("resolution=merge-duplicates");
      expect(writes[0].url.searchParams.get("on_conflict")).toBe("id");
      expect(writes[1].url.searchParams.get("id")).toBe(`in.(${items.map((item) => item.id).join(",")})`);
      expect(db.tables.roadmap_items.map((item) => item.id)).toEqual(nextItems.map((item) => item.id));
    }
    // 신규 저장은 개수 상한 조회가 한 번 늘어난다. 항목 수와 관계없이 요청 수는 같다.
    expect(counts).toEqual([[12, 9], [12, 9]]);
  });

  it("로드맵 5개 목록은 헤더·항목·5년 계획을 세 요청으로 읽는다", async () => {
    const db = fakeSupabase();
    const saved = itemRoadmap();
    const roadmaps = Array.from({ length: 5 }, (_, index) => ({
      ...saved,
      id: `00000000-0000-4000-8000-${String(100 + index).padStart(12, "0")}`,
      items: index === 0 ? [] : [{ ...saved.items[0], id: `00000000-0000-4000-8000-${String(200 + index).padStart(12, "0")}`, memo: `항목 ${index}` }],
      fiveYearPlan: saved.fiveYearPlan.map((entry) => ({ ...entry, text: `계획 ${index}` })),
    }));
    for (const entry of roadmaps) await db.repo.saveRoadmap(entry);
    db.requests.length = 0;
    expect(await db.repo.listRoadmaps()).toEqual(roadmaps.map((entry) => ({ ...entry, createdAt: db.state.now, updatedAt: db.state.now })));
    expect(db.requests).toHaveLength(3);
    expect(db.requests.map((request) => [request.table, request.method])).toEqual([
      ["roadmaps", "GET"], ["roadmap_items", "GET"], ["five_year_plans", "GET"],
    ]);
    for (const request of db.requests.slice(1)) {
      expect(request.url.searchParams.get("roadmap_id")).toBe(`in.(${roadmaps.map((entry) => entry.id).join(",")})`);
      expect(request.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
    }
  });

  it("빈 로드맵 목록은 헤더만 한 번 조회한다", async () => {
    const db = fakeSupabase();
    expect(await db.repo.listRoadmaps()).toEqual([]);
    expect(db.requests.map((request) => [request.table, request.method])).toEqual([["roadmaps", "GET"]]);
  });

  it("insert 요청에는 필터를 붙이거나 owner_id를 보내지 않는다", async () => {
    const db = fakeSupabase();
    await db.repo.saveProfile(profile());
    await db.repo.saveRoadmap(itemRoadmap());
    await db.repo.setNonCreditCheck("FAKE-1", true);
    const inserts = db.requests.filter((request) => request.method === "POST" && !request.headers.get("prefer")?.includes("resolution="));
    expect(inserts.map((request) => request.table)).toEqual(["profiles", "roadmaps", "five_year_plans", "non_credit_checks"]);
    for (const request of inserts) {
      expect([...request.url.searchParams]).toEqual([]);
      expect(request.body).not.toHaveProperty("owner_id");
    }
  });

  it("통신 reject도 행 내용 없이 unavailable로 바꾼다", async () => {
    const db = fakeSupabase();
    db.state.reject = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(db.repo.getProfile()).rejects.toEqual(new RoadmapStorageError("unavailable"));
    expect(log.mock.calls).toEqual([["UNKNOWN"]]);
  });

  it("저장 전 검증 실패는 요청을 보내지 않고, 깨진 서버 데이터는 invalid다", async () => {
    const db = fakeSupabase();
    for (const bad of [{ ...itemRoadmap(), id: "old-id" }, { ...itemRoadmap(), items: [{ ...itemRoadmap().items[0], credits: 3.25 }] } as Roadmap]) {
      await expect(db.repo.saveRoadmap(bad)).rejects.toEqual(new RoadmapStorageError("invalid"));
    }
    expect(db.requests).toEqual([]);
    await db.repo.saveRoadmap(roadmap());
    db.tables.five_year_plans[0].entries = [];
    await expect(db.repo.getRoadmap(firstId)).rejects.toEqual(new RoadmapStorageError("invalid"));
    await expect(db.repo.listRoadmaps()).rejects.toEqual(new RoadmapStorageError("invalid"));
    db.tables.five_year_plans = [];
    const expected = { ...roadmap(), createdAt: db.state.now, updatedAt: db.state.now };
    expect(await db.repo.getRoadmap(firstId)).toEqual(expected);
    expect(await db.repo.listRoadmaps()).toEqual([expected]);
  });

  it("계획 줄 누락은 빈 계획으로 읽고 다른 로드맵의 저장된 계획을 보존한다", async () => {
    const db = fakeSupabase();
    const first = itemRoadmap();
    first.fiveYearPlan[0] = { chips: ["취업"], text: "이미 저장된 계획" };
    const second = roadmap("00000000-0000-4000-8000-000000000020");
    await db.repo.saveRoadmap(first);
    await db.repo.saveRoadmap(second);
    db.tables.five_year_plans = db.tables.five_year_plans.filter((row) => row.roadmap_id !== second.id);
    const expected = [first, second].map((entry) => ({ ...entry, createdAt: db.state.now, updatedAt: db.state.now }));
    expect(await db.repo.listRoadmaps()).toEqual(expected);
    expect(await db.repo.getRoadmap(second.id)).toEqual(expected[1]);
    expect((await db.repo.getRoadmap(second.id))?.fiveYearPlan).toEqual(Array.from({ length: 5 }, () => ({ chips: [], text: "" })));
    second.fiveYearPlan[4].text = "다시 저장한 계획";
    await db.repo.saveRoadmap(second);
    expect((await db.repo.getRoadmap(second.id))?.fiveYearPlan).toEqual(second.fiveYearPlan);
  });

  describe.each([
    { label: "U+0000", character: "\u0000" },
    { label: "짝 없는 상위 서러게이트", character: "\uD800" },
    { label: "짝 없는 하위 서러게이트", character: "\uDFFF" },
  ])("$label 입력은 DB 요청 전에 거절한다", ({ character }) => {
    it.each(["name", "career", "course", "otherCourse", "extracurricular", "academic", "external", "memo", "plan"] as const)("%s는 invalid이며 요청 0회다", async (field) => {
      const db = fakeSupabase();
      const saved = itemRoadmap();
      const value = `가짜${character}내용`;
      if (field === "name" || field === "career") saved[field] = value;
      else if (field === "memo") saved.items[0].memo = value;
      else if (field === "plan") saved.fiveYearPlan[4].text = value;
      else if (field === "course") saved.items = [{ id: itemId, term: "1-1", completed: false, kind: field, courseCode: "FAKE-C", courseName: value, credits: 1, trackId: "FAKE-T" }];
      else if (field === "otherCourse") saved.items = [{ id: itemId, term: "1-1", completed: false, kind: field, name: value, credits: 1 }];
      else if (field === "external") saved.items = [{ id: itemId, term: "1-1", completed: false, kind: field, name: value, category: "기타" }];
      else saved.items = [{ id: itemId, term: "1-1", completed: false, kind: field, name: value }];
      await expect(db.repo.saveRoadmap(saved)).rejects.toEqual(new RoadmapStorageError("invalid"));
      expect(db.requests).toEqual([]);
      expect(db.tables).toEqual({});
    });
  });

  it("대표 변경은 기존 false 후 새 true이고 없는 대표는 기존 값을 보존한다", async () => {
    const db = fakeSupabase();
    await db.repo.saveRoadmap(roadmap());
    await db.repo.saveRoadmap(roadmap(itemId));
    db.requests.length = 0;
    await db.repo.setPrimaryRoadmap(itemId);
    expect(db.requests.filter((request) => request.method === "PATCH").map((request) => request.body)).toEqual([{ is_main: false }, { is_main: true }]);
    await expect(db.repo.setPrimaryRoadmap("missing")).rejects.toEqual(new RoadmapStorageError("not_found"));
    expect(await db.repo.getPrimaryRoadmapId()).toBe(itemId);
    expect(db.tables.roadmaps.filter((row) => row.is_main)).toHaveLength(1);
  });

  it("모든 조회·수정·삭제가 owner 범위를 좁히며 clearAll은 다른 학생·로그인 계정을 건드리지 않는다", async () => {
    const tables: Record<string, Row[]> = { "users": [{ id: studentId }, { id: otherId }] };
    const student = fakeSupabase(studentId, tables);
    const other = fakeSupabase(otherId, tables);
    await student.repo.saveProfile(profile());
    await student.repo.saveRoadmap(itemRoadmap());
    await student.repo.setNonCreditCheck("FAKE-1", true);
    await other.repo.saveProfile(profile());
    await other.repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000050"));
    await other.repo.setNonCreditCheck("FAKE-2", false);
    expect(await other.repo.getRoadmap(firstId)).toBeNull();
    await expect(other.repo.setPrimaryRoadmap(firstId)).rejects.toEqual(new RoadmapStorageError("not_found"));
    await other.repo.deleteRoadmap(firstId);
    expect(await student.repo.getRoadmap(firstId)).not.toBeNull();
    const before = structuredClone(Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.filter((row) => row.owner_id === otherId)])));
    await student.repo.clearAll();
    for (const name of ["profiles", "roadmaps", "roadmap_items", "five_year_plans", "non_credit_checks"]) {
      expect(tables[name].filter((row) => row.owner_id === studentId)).toEqual([]);
      expect(tables[name].filter((row) => row.owner_id === otherId)).toEqual(before[name]);
    }
    expect(tables.users).toEqual([{ id: studentId }, { id: otherId }]);
    for (const request of student.requests.filter((request) => request.method !== "POST")) expect(request.url.searchParams.get("owner_id")).toBe(`eq.${studentId}`);
    for (const request of other.requests.filter((request) => request.method !== "POST")) expect(request.url.searchParams.get("owner_id")).toBe(`eq.${otherId}`);
  });
});

// T-036 공통 시나리오를 옮겨 로컬·메모리·Supabase에 함께 적용한다.
class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

const limitFactories = [
  { name: "로컬", seed: (roadmaps: Roadmap[]) => {
    const storage = new FakeStorage();
    storage.setItem("giljabi:data:v1", JSON.stringify({ version: 1, profile: null, roadmaps, primaryRoadmapId: roadmaps[0]?.id ?? null, nonCreditChecks: {} }));
    return { open: () => createLocalRepository({ storage }), snapshot: () => storage.getItem("giljabi:data:v1"), writes: () => [] };
  } },
  { name: "메모리", seed: (roadmaps: Roadmap[]) => {
    const store: MemoryStore = new Map([[studentId, { version: 1, profile: null, roadmaps: structuredClone(roadmaps), primaryRoadmapId: roadmaps[0]?.id ?? null, nonCreditChecks: {} }]]);
    return { open: () => createMemoryRepository(studentId, { store }), snapshot: () => structuredClone(store.get(studentId)), writes: () => [] };
  } },
  { name: "Supabase", seed: (roadmaps: Roadmap[]) => {
    const db = fakeSupabase(studentId, seedTables(roadmaps));
    return { open: () => createSupabaseRepository(db.client, studentId), snapshot: () => structuredClone(db.tables), writes: () => db.requests.filter((request) => request.method !== "GET") };
  } },
];

describe.each(limitFactories)("$name 저장 상한", ({ seed }) => {
  it("19개에서 20번째는 저장하고 21번째는 저장값·대표를 바꾸지 않으며 기존 수정은 허용한다", async () => {
    const fixture = seed(Array.from({ length: MAX_ROADMAPS - 1 }, (_, index) => roadmapWithItems(0, index)));
    const repo = fixture.open();
    await repo.saveRoadmap(roadmapWithItems(0, MAX_ROADMAPS - 1));
    expect(await repo.listRoadmaps()).toHaveLength(MAX_ROADMAPS);
    const before = fixture.snapshot();
    const writes = fixture.writes().length;
    await expect(repo.saveRoadmap(roadmapWithItems(0, MAX_ROADMAPS))).rejects.toEqual(new RoadmapStorageError("limit"));
    expect(fixture.snapshot()).toEqual(before);
    expect(fixture.writes()).toHaveLength(writes);
    expect(await fixture.open().listRoadmaps()).toHaveLength(MAX_ROADMAPS);
    expect(await fixture.open().getPrimaryRoadmapId()).toBe(limitId(0));
    await repo.saveRoadmap({ ...roadmapWithItems(0), name: "수정한 이름" });
    expect((await fixture.open().getRoadmap(limitId(0)))?.name).toBe("수정한 이름");
  });

  it("항목 200개는 저장하고 201개로 신규·수정 저장하면 모든 저장값이 그대로다", async () => {
    const fixture = seed([]);
    const repo = fixture.open();
    await repo.saveRoadmap(roadmapWithItems(MAX_ROADMAP_ITEMS));
    expect((await fixture.open().getRoadmap(limitId(0)))?.items).toHaveLength(MAX_ROADMAP_ITEMS);
    for (const index of [0, 1]) {
      const before = fixture.snapshot();
      const writes = fixture.writes().length;
      const next = { ...roadmapWithItems(MAX_ROADMAP_ITEMS + 1, index), name: "저장되면 안 됨" };
      next.fiveYearPlan[0].text = "저장되면 안 되는 계획";
      await expect(repo.saveRoadmap(next)).rejects.toEqual(new RoadmapStorageError("limit"));
      expect(fixture.snapshot()).toEqual(before);
      expect(fixture.writes()).toHaveLength(writes);
      expect(await fixture.open().listRoadmaps()).toHaveLength(1);
    }
  });

  it.each([249, 250, 251])("옛 로드맵의 항목 250개 → %s개 저장을 판단하며 거절 시 원본을 보존한다", async (nextCount) => {
    const original = roadmapWithItems(250);
    const fixture = seed([original]);
    const repo = fixture.open();
    expect((await repo.getRoadmap(original.id))?.items).toHaveLength(250);
    const before = fixture.snapshot();
    const next = { ...roadmapWithItems(nextCount), name: "변경한 이름" };
    if (nextCount > original.items.length) {
      await expect(repo.saveRoadmap(next)).rejects.toEqual(new RoadmapStorageError("limit"));
      expect(fixture.snapshot()).toEqual(before);
      expect(fixture.writes()).toEqual([]);
      expect((await fixture.open().getRoadmap(original.id))?.items).toHaveLength(250);
    } else {
      await repo.saveRoadmap(next);
      const reloaded = await fixture.open().getRoadmap(original.id);
      expect(reloaded?.items).toEqual(next.items);
      expect(reloaded?.name).toBe(next.name);
    }
  });

  it("이미 개수 상한을 넘긴 목록도 버리지 않고 기존 로드맵 수정은 허용한다", async () => {
    const fixture = seed(Array.from({ length: MAX_ROADMAPS + 1 }, (_, index) => roadmapWithItems(0, index)));
    const repo = fixture.open();
    expect(await repo.listRoadmaps()).toHaveLength(MAX_ROADMAPS + 1);
    await repo.saveRoadmap({ ...roadmapWithItems(0), name: "기존 것 수정" });
    expect((await fixture.open().getRoadmap(limitId(0)))?.name).toBe("기존 것 수정");
  });
});

describe("Supabase 나눠 읽기", () => {
  it.each([1000, 1001, MAX_ROADMAPS * MAX_ROADMAP_ITEMS])("총 항목 %s개를 동률 position에서도 빠짐·중복 없이 목록으로 읽는다", async (total) => {
    const saved = Array.from({ length: Math.ceil(total / MAX_ROADMAP_ITEMS) }, (_, index) => roadmapWithItems(Math.min(MAX_ROADMAP_ITEMS, total - index * MAX_ROADMAP_ITEMS), index));
    const db = fakeSupabase(studentId, seedTables(saved));
    // 삽입 순서에 기대지 않도록 뒤집는다. 여러 로드맵에 같은 position이 있다.
    db.tables.roadmap_items.reverse();
    const result = await db.repo.listRoadmaps();
    expect(result).toEqual(saved);
    const ids = result.flatMap((entry) => entry.items.map((item) => item.id));
    expect(ids).toHaveLength(total);
    expect(new Set(ids).size).toBe(total);
    const reads = db.requests.filter((request) => request.table === "roadmap_items");
    expect(reads.map((request) => Number(request.url.searchParams.get("offset")))).toEqual(Array.from({ length: Math.floor(total / 1000) + 1 }, (_, index) => index * 1000));
    expect(reads.every((request) => request.url.searchParams.get("order") === "position.asc,id.asc")).toBe(true);
  });

  it("단독 조회와 옛 1,001개 항목 저장도 잘리지 않고 줄이기 때 빠진 항목을 삭제한다", async () => {
    const original = roadmapWithItems(1001);
    const db = fakeSupabase(studentId, seedTables([original]));
    expect(await db.repo.getRoadmap(original.id)).toEqual(original);
    await db.repo.saveRoadmap(original);
    await db.repo.saveRoadmap({ ...original, items: original.items.slice(0, MAX_ROADMAP_ITEMS) });
    expect(db.tables.roadmap_items).toHaveLength(MAX_ROADMAP_ITEMS);
    expect((await db.repo.getRoadmap(original.id))?.items).toEqual(original.items.slice(0, MAX_ROADMAP_ITEMS));
  });

  it("옛 로드맵·계획이 1,001줄이어도 전부 읽고 기본키 순서로 나눈다", async () => {
    const saved = Array.from({ length: 1001 }, (_, index) => {
      const entry = roadmapWithItems(0, index);
      entry.fiveYearPlan[0].text = `가짜 계획 ${index}`;
      return entry;
    });
    const db = fakeSupabase(studentId, seedTables(saved));
    db.tables.roadmaps.reverse();
    db.tables.five_year_plans.reverse();
    expect(await db.repo.listRoadmaps()).toEqual(saved);
    const reads = db.requests.filter((request) => request.table === "five_year_plans");
    expect(reads.map((request) => Number(request.url.searchParams.get("offset")))).toEqual([0, 1000]);
    expect(reads.every((request) => request.url.searchParams.get("order") === "roadmap_id.asc")).toBe(true);
  });
});

const factories: { name: string; create: () => () => RoadmapRepository }[] = [
  { name: "로컬", create: () => {
    const storage = new FakeStorage();
    return () => createLocalRepository({ storage, now: fixedNow });
  } },
  { name: "메모리", create: () => {
    const store: MemoryStore = new Map();
    return () => createMemoryRepository(studentId, { store, now: fixedNow });
  } },
  { name: "Supabase", create: () => {
    const db = fakeSupabase();
    return () => {
      const repo = createSupabaseRepository(db.client, studentId);
      return { ...repo, async saveRoadmap(saved) {
        // DB 시계를 테스트에서 정한다. 입력 시각은 요청에 포함하지 않는다.
        db.state.now = saved.updatedAt;
        await repo.saveRoadmap(saved);
      } };
    };
  } },
];

describe.each(factories)("$name 저장소 공통 동작", ({ create }) => {
  it("빈 저장소는 기본 정보·대표·로드맵이 없고 체크는 비어 있다", async () => {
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
    await repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000020", "2026-02-01T00:00:00.000Z"));
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000010");
    await repo.setPrimaryRoadmap("00000000-0000-4000-8000-000000000020");
    await repo.saveRoadmap({ ...roadmap(), name: "바꾼 이름" });
    await repo.deleteRoadmap("00000000-0000-4000-8000-000000000010");
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000020");
  });

  it("대표 삭제 시 updatedAt 최신을 고르고 마지막 삭제 후 null로 되돌린다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000030", "2026-03-01T00:00:00.000Z"));
    await repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000040", "2026-02-01T00:00:00.000Z"));
    await repo.deleteRoadmap("00000000-0000-4000-8000-000000000010");
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000030");
    await repo.deleteRoadmap("00000000-0000-4000-8000-000000000030");
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000040");
    await repo.deleteRoadmap("00000000-0000-4000-8000-000000000040");
    expect(await repo.getPrimaryRoadmapId()).toBeNull();
    await repo.saveRoadmap(roadmap());
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000010");
  });

  it("updatedAt 내림차순으로 정렬하고 동률이면 저장 순서를 유지한다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000050", "2026-02-01T00:00:00.000Z"));
    await repo.saveRoadmap(roadmap("00000000-0000-4000-8000-000000000060", "2026-02-01T00:00:00.000Z"));
    expect((await repo.listRoadmaps()).map((entry) => entry.id)).toEqual(["00000000-0000-4000-8000-000000000050", "00000000-0000-4000-8000-000000000060", "00000000-0000-4000-8000-000000000010"]);
    await repo.deleteRoadmap("00000000-0000-4000-8000-000000000010");
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000050");
    const updated = { ...roadmap("00000000-0000-4000-8000-000000000060", "2026-03-01T00:00:00.000Z"), createdAt: "2026-02-01T00:00:00.000Z", name: "바꾼 이름" };
    await repo.saveRoadmap(updated);
    expect(await repo.listRoadmaps()).toEqual([updated, roadmap("00000000-0000-4000-8000-000000000050", "2026-02-01T00:00:00.000Z")]);
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000050");
  });

  it("없는 대표 지정은 not_found이고 없는 로드맵 삭제는 아무것도 바꾸지 않는다", async () => {
    const repo = create()();
    await repo.saveRoadmap(roadmap());
    await expect(repo.setPrimaryRoadmap("missing")).rejects.toEqual(new RoadmapStorageError("not_found"));
    await repo.deleteRoadmap("missing");
    expect(await repo.listRoadmaps()).toEqual([roadmap()]);
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000010");
  });

  it("검증 실패는 invalid이며 기존 프로필·로드맵·대표를 보존한다", async () => {
    const repo = create()();
    const saved = itemRoadmap();
    await repo.saveProfile(profile());
    await repo.saveRoadmap(saved);
    await expect(repo.saveProfile({ ...profile(), admissionYear: 0 })).rejects.toEqual(new RoadmapStorageError("invalid"));
    for (const invalid of [
      { ...saved, name: " " },
      { ...saved, name: "x".repeat(41) },
      { ...saved, updatedAt: "invalid-date" },
      { ...saved, fiveYearPlan: [] },
      { ...saved, items: [{ ...saved.items[0], credits: -1 }] } as Roadmap,
    ]) {
      await expect(repo.saveRoadmap(invalid)).rejects.toEqual(new RoadmapStorageError("invalid"));
    }
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.listRoadmaps()).toEqual([saved]);
    expect(await repo.getPrimaryRoadmapId()).toBe(saved.id);
  });

  it("문자열을 다듬고 스키마 밖 필드는 저장하지 않는다", async () => {
    const repo = create()();
    await repo.saveProfile({ ...profile(), extra: "discard" } as Profile);
    await repo.saveRoadmap({ ...roadmap(), id: " 00000000-0000-4000-8000-000000000010 ", name: " 이름 ", extra: "discard" } as Roadmap);
    expect(await repo.getProfile()).toEqual(profile());
    expect(await repo.getRoadmap("00000000-0000-4000-8000-000000000010")).toEqual({ ...roadmap(), name: "이름" });
    expect(await repo.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000010");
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
    expect(await reloaded.getPrimaryRoadmapId()).toBe("00000000-0000-4000-8000-000000000010");
  });
});
