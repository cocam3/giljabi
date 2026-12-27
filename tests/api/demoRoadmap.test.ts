import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/demo-roadmap/route";
import * as rulesLoader from "@/lib/data/loadRules";
import { generateDemoData } from "@/lib/db/demo/generate";
import { createLocalRepository } from "@/lib/roadmap/localRepository";
import { roadmapSchema } from "@/lib/roadmap/schema";
import {
  DEMO_ROADMAP_ID,
  demoRoadmapResponseSchema,
  isDemoRoadmapId,
  openDemoRoadmap,
  readDemoProfile,
} from "@/components/roadmap/demoRoadmap";

const now = new Date("2026-12-24T00:00:00.000Z");
const fixtures = await rulesLoader.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
const scenario = generateDemoData(fixtures, { seed: 20261224, now }).scenarios["third-year-partial"];

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("GET /api/demo-roadmap", () => {
  it("로그인 없이 실제 CSV의 시나리오 ②(두 트랙) 하나만 돌려준다", async () => {
    vi.useFakeTimers({ now });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    const parsed = demoRoadmapResponseSchema.parse(body);
    const rules = await rulesLoader.loadRules();
    const expected = generateDemoData(rules, { seed: 20261224, now }).scenarios["third-year-partial"];
    expect(body).toEqual(expected);
    expect(parsed.roadmap.isPublic).toBe(false);
    // 심사위원이 두 트랙 판정을 바로 보도록 1·2트랙이 다 있는 시나리오 ②를 쓴다.
    expect(parsed.roadmap.track2Id).not.toBeNull();
    expect(parsed.roadmap.track2Id).not.toBe(parsed.roadmap.track1Id);
    expect(parsed.profile).toMatchObject({ currentYear: 3, currentSemester: 2 });
    const courses = parsed.roadmap.items.filter((item) => item.kind === "course");
    expect(courses.length).toBeGreaterThan(0);
    for (const item of courses) {
      expect(rules.courses.some((row) => row.course_code === item.courseCode && row.track_id === item.trackId
        && row.course_name === item.courseName && row.credits === item.credits)).toBe(true);
    }
    expect(new Set(courses.map((item) => item.courseCode)).size).toBe(courses.length);
    const forbidden = /"(?:email|studentId|student_id|phone|phoneNumber|fullName|full_name|affiliation)"\s*:/;
    expect(JSON.stringify(body)).not.toMatch(forbidden);
    expect(Object.keys(body).sort()).toEqual(["profile", "roadmap"]);
  });

  it("학교 CSV를 읽지 못하면 대체 데이터를 만들거나 상세 오류를 노출하지 않는다", async () => {
    vi.spyOn(rulesLoader, "loadRules").mockRejectedValue(new Error("FAKE-private-path"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body).toEqual({ error: expect.any(String) });
    expect(JSON.stringify(body)).not.toContain("FAKE-private-path");
  });
});

describe("이 기기의 예시 로드맵", () => {
  it("같은 제목의 실제 로드맵을 보존하고 저장 시 표시로만 다시 연다", async () => {
    const storage = new MemoryStorage();
    const repository = createLocalRepository({ storage });
    const real = roadmapSchema.parse({ ...scenario.roadmap, id: "FAKE-real", name: "예시 로드맵 (예시 데이터)" });
    await repository.saveRoadmap(real);
    const profile = { admissionYear: 2020, currentYear: 4 as const, currentSemester: 2 as const, dayNight: "주간" as const };
    await repository.saveProfile(profile);
    const fetchFn = vi.fn<typeof fetch>(async () => Response.json(scenario));
    expect(await openDemoRoadmap(repository, fetchFn, storage)).toBe(DEMO_ROADMAP_ID);
    expect(fetchFn).toHaveBeenCalledWith("/api/demo-roadmap", { cache: "no-store", credentials: "omit" });
    const saved = await repository.getRoadmap(DEMO_ROADMAP_ID);
    expect(saved).toMatchObject({ name: "예시 로드맵 (예시 데이터)", isPublic: false });
    await repository.saveRoadmap({ ...saved!, name: "FAKE-바꾼 제목" });
    const reloaded = createLocalRepository({ storage });
    expect(await openDemoRoadmap(reloaded, fetchFn, storage)).toBe(DEMO_ROADMAP_ID);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(await reloaded.listRoadmaps()).toHaveLength(2);
    expect(await reloaded.getRoadmap(real.id)).toEqual(real);
    expect(await reloaded.getProfile()).toEqual(profile);
    expect(readDemoProfile(storage)).toEqual(scenario.profile);
    expect(isDemoRoadmapId(saved!.id)).toBe(true);
    expect(isDemoRoadmapId(real.id)).toBe(false);
  });

  it("겹쳐 눌러도 하나만 남으며 /me가 쓰는 clearAll로 예시와 표시 정보를 지운다", async () => {
    const storage = new MemoryStorage();
    storage.setItem("FAKE-other-app", "keep");
    const repository = createLocalRepository({ storage });
    const fetchFn = vi.fn<typeof fetch>(async () => Response.json(scenario));
    const results = await Promise.all([
      openDemoRoadmap(repository, fetchFn, storage), openDemoRoadmap(repository, fetchFn, storage),
    ]);
    expect(results).toEqual([DEMO_ROADMAP_ID, DEMO_ROADMAP_ID]);
    expect(await repository.listRoadmaps()).toHaveLength(1);
    await repository.clearAll();
    expect(await repository.listRoadmaps()).toEqual([]);
    expect(readDemoProfile(storage)).toBeNull();
    expect(storage.getItem("FAKE-other-app")).toBe("keep");
    expect(await openDemoRoadmap(repository, fetchFn, storage)).toBe(DEMO_ROADMAP_ID);
    expect(await repository.listRoadmaps()).toHaveLength(1);
  });

  it("API 오류나 잘못된 응답이면 빈 예시를 저장하지 않는다", async () => {
    const storage = new MemoryStorage();
    const repository = createLocalRepository({ storage });
    const failed = vi.fn<typeof fetch>(async () => Response.json({ error: "FAKE-error" }, { status: 503 }));
    await expect(openDemoRoadmap(repository, failed, storage)).rejects.toThrow("불러오지 못했어요");
    const invalid = vi.fn<typeof fetch>(async () => Response.json({ roadmap: {} }));
    await expect(openDemoRoadmap(repository, invalid, storage)).rejects.toMatchObject({ code: "invalid" });
    expect(await repository.listRoadmaps()).toEqual([]);
    expect(readDemoProfile(storage)).toBeNull();
  });

  it("브라우저 저장이 차단되면 성공으로 처리하지 않는다", async () => {
    const storage = new MemoryStorage();
    const repository = createLocalRepository({ storage });
    vi.spyOn(storage, "setItem").mockImplementation(() => { throw new Error("FAKE-blocked-storage"); });
    const fetchFn = vi.fn<typeof fetch>(async () => Response.json(scenario));
    await expect(openDemoRoadmap(repository, fetchFn, storage)).rejects.toThrow();
    expect(await repository.listRoadmaps()).toEqual([]);
  });
});
