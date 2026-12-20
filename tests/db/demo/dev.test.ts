import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { loadRules, RulesValidationError } from "@/lib/data/loadRules";
import { loadDemoRules } from "@/lib/db/demo/loadDevRules";
import { createMemoryRepository, resetDemoMemoryStore, type MemoryStore } from "@/lib/db/memoryRepository";
import { DEV_USER_IDS, DEV_USER_COOKIE_NAME, getDevUserRole } from "@/lib/db/devAuth";
import { getCurrentUserId, isCurrentUserAdmin } from "@/lib/db/auth";
import { GET as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import DemoDataBanner from "@/components/DemoDataBanner";

const mocks = vi.hoisted(() => ({ cookie: undefined as string | undefined, get: vi.fn(), cookies: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/data/loadRules", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/data/loadRules")>(), loadRules: vi.fn(),
}));
const actual = await vi.importActual<typeof import("@/lib/data/loadRules")>("@/lib/data/loadRules");
const fixtures = await actual.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  mocks.cookie = undefined;
  mocks.get.mockImplementation(() => mocks.cookie ? { value: mocks.cookie } : undefined);
  mocks.cookies.mockResolvedValue({ get: mocks.get });
  vi.mocked(loadRules).mockReset().mockResolvedValue(structuredClone(fixtures));
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("demo 인증과 띠", () => {
  test("demo 로그인은 고정 ID·관리자 아님, 재로그인은 시나리오 ①로 되돌린다", async () => {
    const response = await login(new Request("http://localhost/api/auth/login?as=demo&next=/plan"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/plan");
    expect(response.cookies.get(DEV_USER_COOKIE_NAME)?.value).toBe("demo");
    mocks.cookie = "demo";
    expect(await getDevUserRole()).toBe("demo");
    expect(await getCurrentUserId()).toBe(DEV_USER_IDS.demo);
    expect(await isCurrentUserAdmin()).toBe(false);
    const repo = createMemoryRepository(DEV_USER_IDS.demo);
    const initial = await repo.listRoadmaps();
    expect(await repo.getProfile()).toMatchObject({ currentYear: 2, currentSemester: 1 });
    expect(initial).toHaveLength(1);
    expect(await repo.getPrimaryRoadmapId()).toBe(initial[0].id);
    expect(initial[0].track2Id).toBeNull();
    await repo.clearAll();
    expect(await createMemoryRepository(DEV_USER_IDS.demo).listRoadmaps()).toEqual([]);
    await login(new Request("http://localhost/api/auth/login?as=demo"));
    expect(await repo.listRoadmaps()).toEqual(initial);
    const banner = await DemoDataBanner();
    expect(banner?.props.role).toBe("status");
    expect(banner?.props.children).toBe("예시 데이터로 보는 중");
    const result = await logout(new Request("http://localhost/api/auth/logout", { method: "POST" }));
    expect(result.status).toBe(303);
    expect(result.cookies.get(DEV_USER_COOKIE_NAME)?.maxAge).toBe(0);
    mocks.cookie = undefined;
    expect(await DemoDataBanner()).toBeNull();
  });
  test.each([undefined, "student", "admin"])("%s에는 띠가 없다", async (role) => {
    mocks.cookie = role;
    expect(await DemoDataBanner()).toBeNull();
  });
  test("배포 none 모드는 demo 쿠키를 읽지 않으며 로그인은 503", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mocks.cookie = "demo";
    expect(await getDevUserRole()).toBeNull();
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    expect(await DemoDataBanner()).toBeNull();
    const response = await login(new Request("http://localhost/api/auth/login?as=demo"));
    expect(response.status).toBe(503);
    expect(mocks.cookies).not.toHaveBeenCalled();
    expect(loadRules).not.toHaveBeenCalled();
  });
});

describe("demo 메모리 초기화", () => {
  test("동시 요청의 초기화는 한 번, 수정과 모두 지우기 이후에는 다시 채우지 않는다", async () => {
    const store: MemoryStore = new Map();
    const first = createMemoryRepository(DEV_USER_IDS.demo, { store });
    const second = createMemoryRepository(DEV_USER_IDS.demo, { store });
    let resolveRules!: (rules: typeof fixtures) => void;
    vi.mocked(loadRules).mockImplementationOnce(() => new Promise((resolve) => { resolveRules = resolve; }));
    const a = first.listRoadmaps();
    const b = second.getProfile();
    const edit = second.saveProfile({ admissionYear: 2020, dayNight: "야간", currentYear: 4, currentSemester: 2 });
    await vi.waitFor(() => expect(loadRules).toHaveBeenCalledTimes(1));
    resolveRules(fixtures);
    await Promise.all([a, b, edit]);
    expect(await first.getProfile()).toMatchObject({ admissionYear: 2020 });
    const roadmap = (await first.listRoadmaps())[0];
    await second.saveRoadmap({ ...roadmap, name: "예시 수정한 제목" });
    expect((await createMemoryRepository(DEV_USER_IDS.demo, { store }).listRoadmaps())[0].name).toBe("예시 수정한 제목");
    await Promise.all([first.setNonCreditCheck("FAKE-A", true), second.setNonCreditCheck("FAKE-B", true)]);
    expect(await first.getNonCreditChecks()).toEqual({ "FAKE-A": true, "FAKE-B": true });
    await first.clearAll();
    expect(await second.listRoadmaps()).toEqual([]);
    expect(await second.getProfile()).toBeNull();
    expect(await second.getPrimaryRoadmapId()).toBeNull();
    expect(loadRules).toHaveBeenCalledTimes(1);
    await resetDemoMemoryStore(store);
    expect(await first.getProfile()).toMatchObject({ currentYear: 2, currentSemester: 1 });
    expect((await first.listRoadmaps())[0]).toEqual(roadmap);
  });
  test("student·admin 저장소는 비어 있으며 demo와 분리된다", async () => {
    const store: MemoryStore = new Map();
    await createMemoryRepository(DEV_USER_IDS.demo, { store }).listRoadmaps();
    for (const id of [DEV_USER_IDS.student, DEV_USER_IDS.admin]) {
      const repo = createMemoryRepository(id, { store });
      expect(await repo.listRoadmaps()).toEqual([]);
      expect(await repo.getProfile()).toBeNull();
      expect(await repo.getPrimaryRoadmapId()).toBeNull();
    }
    expect(loadRules).toHaveBeenCalledTimes(1);
  });
  test("배포 경로에서 demo 저장소를 직접 열어도 학교·fixtures를 읽지 않는다", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await createMemoryRepository(DEV_USER_IDS.demo, { store: new Map() }).listRoadmaps()).toEqual([]);
    await resetDemoMemoryStore(new Map());
    expect(loadRules).not.toHaveBeenCalled();
  });
  test("Supabase가 설정된 개발 서버에서는 예시 데이터를 채우지 않는다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.com");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "FAKE-anon-key");
    const store: MemoryStore = new Map();
    expect(await createMemoryRepository(DEV_USER_IDS.demo, { store }).listRoadmaps()).toEqual([]);
    await resetDemoMemoryStore(store);
    expect(store.size).toBe(0);
    expect(loadRules).not.toHaveBeenCalled();
  });
  test("초기화 오류를 숨기지 않고 다음 요청에서 재시도한다", async () => {
    const repo = createMemoryRepository(DEV_USER_IDS.demo, { store: new Map() });
    vi.mocked(loadRules).mockRejectedValueOnce(new Error("FAKE-읽기실패"));
    await expect(repo.listRoadmaps()).rejects.toThrow("FAKE-읽기실패");
    expect(await repo.listRoadmaps()).toHaveLength(1);
  });
});

describe("개발 학교 데이터 읽기", () => {
  test("기본 loadRules가 우선이며 검증 오류일 때만 개발 fixtures를 읽는다", async () => {
    expect(await loadDemoRules()).toEqual(fixtures);
    expect(loadRules).toHaveBeenCalledExactlyOnceWith();
    vi.mocked(loadRules).mockClear().mockRejectedValueOnce(new RulesValidationError([]));
    expect(await loadDemoRules()).toEqual(fixtures);
    expect(loadRules).toHaveBeenNthCalledWith(1);
    expect(loadRules).toHaveBeenNthCalledWith(2, "tests/fixtures/rules", { fileSuffix: ".fake.csv" });
  });
  test.each(["production", "test"])("%s에서는 fixtures로 대체하지 않는다", async (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    vi.mocked(loadRules).mockRejectedValue(new RulesValidationError([]));
    await expect(loadDemoRules()).rejects.toBeInstanceOf(RulesValidationError);
    expect(loadRules).toHaveBeenCalledExactlyOnceWith();
  });
  test("개발 모드라도 VERCEL이면 fixtures로 대체하지 않는다", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.mocked(loadRules).mockRejectedValue(new RulesValidationError([]));
    await expect(loadDemoRules()).rejects.toBeInstanceOf(RulesValidationError);
    expect(loadRules).toHaveBeenCalledExactlyOnceWith();
  });
});
