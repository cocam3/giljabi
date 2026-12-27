import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { CookieMethodsServer } from "@supabase/ssr";
import { AuthSessionMissingError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/db/env";
import { createSupabaseServerClient } from "@/lib/db/server";
import { createSupabaseBrowserClient } from "@/lib/db/browser";
import { getCurrentUserId, isCurrentUserAdmin, safeNextPath } from "@/lib/db/auth";
import { GET as login } from "@/app/api/auth/login/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me } from "@/app/api/auth/me/route";
import { proxy, config } from "@/proxy";
import * as rules from "@/lib/data";
// 설치된 Next.js의 테스트 API는 아직 Middleware 이름으로 내보낸다.
import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";

const mocks = vi.hoisted(() => {
  const auth = {
    getUser: vi.fn(), signInWithOAuth: vi.fn(),
    exchangeCodeForSession: vi.fn(), signOut: vi.fn(),
  };
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const client = { auth, from };
  return {
    auth, from, select, eq, maybeSingle, cookieSet: vi.fn(), cookieGetAll: vi.fn(() => []),
    createServerClient: vi.fn<(url: string, key: string, options: { cookies: CookieMethodsServer }) => typeof client>(() => client),
    createBrowserClient: vi.fn(() => client),
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: mocks.createServerClient,
  createBrowserClient: mocks.createBrowserClient,
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ getAll: mocks.cookieGetAll, set: mocks.cookieSet })),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(async () => {}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
  mocks.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
  mocks.auth.signInWithOAuth.mockResolvedValue({ data: { url: "https://example.com/fake-oauth" }, error: null });
  mocks.auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  mocks.auth.signOut.mockResolvedValue({ error: null });
  mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("로그인 뒤 돌아갈 주소", () => {
  test.each(["/plan", "/", "/plan?tab=1#term", "/한글"])("내부 주소 %s를 허용한다", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });
  test.each([null, "", "//evil.com", "/\\evil.com", "/\\\\evil.com", "https://evil.com", "plan", "/\t/evil.com", "/\n\\evil.com"])(
    "외부 주소·잘못된 주소 %s는 /로 바꾼다", (path) => expect(safeNextPath(path)).toBe("/"),
  );
});

describe("Supabase 환경변수", () => {
  test("두 값이 있으면 검증된 값만 반환한다", () => {
    expect(getSupabaseEnv()).toEqual({ url: "https://fake-project.supabase.co", anonKey: "fake-anon-key" });
  });
  test.each([undefined, ""])("어느 값이든 %s이면 null이다", (value) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", value);
    expect(getSupabaseEnv()).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", value);
    expect(getSupabaseEnv()).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", value);
    expect(getSupabaseEnv()).toBeNull();
  });
  test.each(["not-a-url", "ftp://example.com", " "])("잘못된 URL %s는 오류다", (url) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    expect(() => getSupabaseEnv()).toThrow();
  });
  test("공백뿐인 키는 오류다", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", " ");
    expect(() => getSupabaseEnv()).toThrow();
  });
});

describe("환경변수 없는 체험 모드", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
  });
  test("클라이언트·사용자·관리자 조회와 proxy는 연결 없이 통과한다", async () => {
    expect(await createSupabaseServerClient()).toBeNull();
    expect(createSupabaseBrowserClient()).toBeNull();
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    const response = await proxy(new NextRequest("http://localhost:3000/plan"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(mocks.createServerClient).not.toHaveBeenCalled();
    expect(mocks.createBrowserClient).not.toHaveBeenCalled();
  });
  test("네 API 모두 같은 503 JSON을 반환한다", async () => {
    const request = new Request("http://localhost:3000/api/auth/login");
    for (const response of [await login(request), await callback(request), await logout(request), await me()]) {
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "서버 설정이 아직 없어요" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});

describe("사용자와 관리자 확인", () => {
  test("세션이 없으면 null·false이며 관리자 테이블을 읽지 않는다", async () => {
    mocks.auth.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  test("getUser로 확인한 사용자 자신의 관리자 행만 조회한다", async () => {
    mocks.auth.getUser.mockResolvedValue({ data: { user: { id: "fake-user" } }, error: null });
    expect(await getCurrentUserId()).toBe("fake-user");
    expect(await isCurrentUserAdmin()).toBe(false);
    mocks.maybeSingle.mockResolvedValue({ data: { user_id: "fake-user" }, error: null });
    expect(await isCurrentUserAdmin()).toBe(true);
    expect(mocks.from).toHaveBeenCalledWith("admins");
    expect(mocks.select).toHaveBeenCalledWith("user_id");
    expect(mocks.eq).toHaveBeenCalledWith("user_id", "fake-user");
  });
  test("인증·DB 장애는 로그인 안 함으로 숨기지 않는다", async () => {
    const error = new Error("fake service failure");
    mocks.auth.getUser.mockResolvedValue({ data: { user: null }, error });
    await expect(getCurrentUserId()).rejects.toBe(error);
    mocks.auth.getUser.mockResolvedValue({ data: { user: { id: "fake-user" } }, error: null });
    mocks.maybeSingle.mockResolvedValue({ data: null, error });
    await expect(isCurrentUserAdmin()).rejects.toBe(error);
  });
  test.each([false, true])("me는 로그인·관리자 여부만 반환한다 (관리자 %s)", async (admin) => {
    mocks.auth.getUser.mockResolvedValue({
      data: { user: { id: "fake-user", email: "fake@example.com", user_metadata: { name: "가짜 이름" } } }, error: null,
    });
    mocks.maybeSingle.mockResolvedValue({ data: admin ? { user_id: "fake-user" } : null, error: null });
    const response = await me();
    expect(await response.json()).toEqual({ loggedIn: true, isAdmin: admin });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
  test("me는 로그인하지 않았으면 두 값 모두 false다", async () => {
    expect(await (await me()).json()).toEqual({ loggedIn: false, isAdmin: false });
  });
});

describe("인증 API 리디렉션", () => {
  test("로그인은 구글 OAuth에 안전한 콜백을 전달하고 302를 보낸다", async () => {
    const response = await login(new Request("http://localhost:3000/api/auth/login?next=%2Fplan%3Ftab%3D1"));
    expect(mocks.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google", options: { redirectTo: "http://localhost:3000/api/auth/callback?next=%2Fplan%3Ftab%3D1" },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/fake-oauth");
  });
  test.each(["/plan", "//evil.com", "/\\evil.com"])("콜백에서 코드를 교환하고 안전한 주소로 이동한다: %s", async (next) => {
    const request = new Request(`http://localhost:3000/api/auth/callback?code=fake-code&next=${encodeURIComponent(next)}`);
    const response = await callback(request);
    expect(mocks.auth.exchangeCodeForSession).toHaveBeenCalledWith("fake-code");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`http://localhost:3000${safeNextPath(next)}`);
  });
  test.each(["missing", "exchange"])("콜백 실패(%s)는 일반 실패 주소로만 이동한다", async (reason) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.auth.exchangeCodeForSession.mockResolvedValue({ error: new Error("fake exchange failure") });
    const response = await callback(new Request(`http://localhost:3000/api/auth/callback${reason === "exchange" ? "?code=fake" : ""}`));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://localhost:3000/?login=failed");
    expect(log).toHaveBeenCalled();
  });
  test("로그아웃 성공 뒤 303으로 홈에 돌아간다", async () => {
    const response = await logout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }));
    expect(mocks.auth.signOut).toHaveBeenCalledOnce();
    expect(mocks.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });
});

describe("SSR 쿠키와 캐시 방지", () => {
  test("서버 조회는 읽기 전용이고 Route Handler는 쿠키·헤더를 쓴다", async () => {
    await createSupabaseServerClient();
    expect(mocks.createServerClient.mock.lastCall?.[2].cookies.setAll).toBeUndefined();
    const headers = new Headers();
    await createSupabaseServerClient(headers);
    const methods = mocks.createServerClient.mock.lastCall![2].cookies;
    methods.getAll();
    expect(mocks.cookieGetAll).toHaveBeenCalled();
    await methods.setAll!([{ name: "fake-token", value: "fake", options: { path: "/" } }], { "Cache-Control": "private, no-store" });
    expect(mocks.cookieSet).toHaveBeenCalledWith("fake-token", "fake", { path: "/" });
    expect(headers.get("Cache-Control")).toBe("private, no-store");
  });
  test("proxy는 갱신 쿠키를 요청과 응답 모두에 전달하고 헤더를 보존한다", async () => {
    mocks.auth.getUser.mockImplementationOnce(async () => {
      const methods = mocks.createServerClient.mock.lastCall![2].cookies;
      await methods.setAll!([{ name: "fake-token", value: "refreshed", options: { path: "/" } }], {
        "Cache-Control": "private, no-store", Expires: "0",
      });
      await methods.setAll!([{ name: "fake-other", value: "second", options: { path: "/" } }], {});
      return { data: { user: null }, error: null };
    });
    const request = new NextRequest("http://localhost:3000/plan");
    const response = await proxy(request);
    expect(request.cookies.get("fake-token")?.value).toBe("refreshed");
    expect(response.cookies.get("fake-token")?.value).toBe("refreshed");
    expect(response.cookies.get("fake-other")?.value).toBe("second");
    expect(response.headers.get("x-middleware-request-cookie")).toContain("fake-other=second");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Expires")).toBe("0");
    expect(response.headers.get("location")).toBeNull();
  });
  test("실제 트랙만 200이고, 없는 트랙은 스트리밍 전 404다", async () => {
    const data = await rules.loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
    vi.spyOn(rules, "loadRulesWithDevFallback").mockResolvedValue({ data, isFake: true });
    const first = encodeURIComponent(data.tracks[0].track_id);
    for (const [path, status] of [[first, 200], ["없는값", 404], ["missing.svg", 404]] as const) {
      const url = new URL(`/tracks/${path}`, "http://localhost:3000");
      expect(doesProxyMatch({ config, nextConfig: {}, url: url.href })).toBe(true);
      const response = await proxy(new NextRequest(url));
      expect(response.status).toBe(status);
      expect(response.headers.get("x-middleware-rewrite")).toBe(
        status === 404 ? new URL("/tracks/errors/missing", url).href : null,
      );
    }
  });
  test.each(["/_next/static/chunk.js", "/_next/image?url=x", "/favicon.ico", "/image.png", "/font.woff2"])(
    "정적 파일 %s에서는 proxy를 실행하지 않는다", (url) => {
      expect(doesProxyMatch({ config, nextConfig: {}, url })).toBe(false);
    },
  );
  test.each(["/", "/plan", "/api/auth/me", "/api/auth/callback?code=fake"])("앱 요청 %s는 proxy를 거친다", (url) => {
    expect(doesProxyMatch({ config, nextConfig: {}, url })).toBe(true);
  });
});
