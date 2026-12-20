import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { CookieMethodsServer } from "@supabase/ssr";
import type { NextResponse } from "next/server";
import { getBackendMode } from "@/lib/db/mode";
import { getDevUserRole } from "@/lib/db/devAuth";
import { getCurrentUserId, isCurrentUserAdmin } from "@/lib/db/auth";
import { GET as login } from "@/app/api/auth/login/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me } from "@/app/api/auth/me/route";

const mocks = vi.hoisted(() => {
  const cookieJar = new Map<string, string>();
  const cookieGet = vi.fn((name: string) => {
    const value = cookieJar.get(name);
    return value === undefined ? undefined : { name, value };
  });
  const cookieGetAll = vi.fn(() => Array.from(cookieJar, ([name, value]) => ({ name, value })));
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
    cookieJar, cookieGet, cookieGetAll, auth, maybeSingle, from, eq,
    createServerClient: vi.fn<(url: string, key: string, options: { cookies: CookieMethodsServer }) => typeof client>(() => client),
  };
});

vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet, getAll: mocks.cookieGetAll })),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(async () => {}),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieJar.clear();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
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

function applyResponseCookies(response: NextResponse) {
  // 브라우저처럼 응답 쿠키를 다음 요청의 쿠키 저장소에 반영한다.
  for (const cookie of response.cookies.getAll()) {
    if (cookie.maxAge === 0) mocks.cookieJar.delete(cookie.name);
    else mocks.cookieJar.set(cookie.name, cookie.value);
  }
}

describe("백엔드 모드 판정", () => {
  test.each([
    ["development", undefined, "dev"],
    ["development", "", "dev"],
    ["development", "1", "none"],
    ["development", "0", "none"],
    ["production", undefined, "none"],
    ["production", "1", "none"],
    ["test", undefined, "none"],
    ["test", "1", "none"],
  ] as const)("키 없음: NODE_ENV=%s, VERCEL=%s → %s", (nodeEnv, vercel, expected) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL", vercel);
    expect(getBackendMode()).toBe(expected);
  });

  test.each(["development", "production", "test"] as const)("키가 있으면 %s에서도 Supabase가 우선이다", (nodeEnv) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    expect(getBackendMode()).toBe("supabase");
    vi.stubEnv("VERCEL", "1");
    expect(getBackendMode()).toBe("supabase");
  });

  test.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"])("%s만 있으면 개발 모드다", (name) => {
    vi.stubEnv(name, name.endsWith("URL") ? "https://fake-project.supabase.co" : "fake-anon-key");
    expect(getBackendMode()).toBe("dev");
  });

  test.each([
    ["not-a-url", "fake-anon-key"],
    ["ftp://example.com", "fake-anon-key"],
    ["https://fake-project.supabase.co", " "],
  ])("환경변수 형식 오류를 개발 모드로 숨기지 않는다: %s", async (url, key) => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", key);
    expect(() => getBackendMode()).toThrow();
    await expect(login(new Request("http://localhost:3000/api/auth/login"))).rejects.toThrow();
    expect(mocks.cookieGet).not.toHaveBeenCalled();
  });
});

describe("개발용 로그인", () => {
  test.each([
    ["", "student", "00000000-0000-4000-8000-000000000001", false],
    ["?as=student", "student", "00000000-0000-4000-8000-000000000001", false],
    ["?as=root", "student", "00000000-0000-4000-8000-000000000001", false],
    ["?as=admin", "admin", "00000000-0000-4000-8000-000000000002", true],
  ] as const)("로그인%s → 쿠키 → 사용자 조회 → 로그아웃", async (query, role, id, isAdmin) => {
    expect(await (await me()).json()).toEqual({ loggedIn: false, isAdmin: false, devMode: true });
    const response = await login(new Request(`http://localhost:3000/api/auth/login${query}`));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const cookie = response.cookies.get("giljabi_dev_user");
    expect(cookie).toMatchObject({
      name: "giljabi_dev_user", value: role, httpOnly: true,
      sameSite: "lax", path: "/", maxAge: 604800,
    });
    expect(response.headers.get("set-cookie")).not.toMatch(/;\s*Secure/i);
    expect(Number(cookie?.expires)).toBeGreaterThan(Date.now() + 604799000);
    expect(Number(cookie?.expires)).toBeLessThanOrEqual(Date.now() + 604800000);
    applyResponseCookies(response);
    expect(await getCurrentUserId()).toBe(id);
    expect(await isCurrentUserAdmin()).toBe(isAdmin);
    const meResponse = await me();
    expect(await meResponse.json()).toEqual({ loggedIn: true, isAdmin, devMode: true });
    expect(meResponse.headers.get("Cache-Control")).toBe("no-store");

    const logoutResponse = await logout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }));
    expect(logoutResponse.status).toBe(303);
    const logoutLocation = logoutResponse.headers.get("location")!;
    expect(logoutLocation).toBe("/");
    expect(logoutLocation.startsWith("/")).toBe(true);
    expect(logoutLocation.startsWith("//")).toBe(false);
    expect(() => new URL(logoutLocation)).toThrow(TypeError);
    expect(new URL(logoutLocation, "http://192.168.0.5:3000").host).toBe("192.168.0.5:3000");
    expect(logoutResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(logoutResponse.cookies.get("giljabi_dev_user")).toMatchObject({ value: "", path: "/", maxAge: 0 });
    applyResponseCookies(logoutResponse);
    expect(await getCurrentUserId()).toBeNull();
    expect(await (await me()).json()).toEqual({ loggedIn: false, isAdmin: false, devMode: true });
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });

  test.each([undefined, "", "root", "Admin", "00000000-0000-4000-8000-000000000002"])("허용하지 않은 쿠키 %s는 로그인하지 않은 상태다", async (value) => {
    if (value !== undefined) mocks.cookieJar.set("giljabi_dev_user", value);
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    expect(await (await me()).json()).toEqual({ loggedIn: false, isAdmin: false, devMode: true });
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });

  test.each([
    ["/me", "/me"],
    ["/plan?tab=1", "/plan?tab=1"],
    ["/plan?q=데이터 분석", "/plan?q=%EB%8D%B0%EC%9D%B4%ED%84%B0%20%EB%B6%84%EC%84%9D"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
  ])("로그인 뒤 안전한 내부 주소로만 이동한다: %s", async (next, expected) => {
    const response = await login(new Request(`http://localhost:3000/api/auth/login?next=${encodeURIComponent(next)}`, {
      headers: { Host: "192.168.0.5:3000" },
    }));
    expect(response.status).toBe(302);
    const location = response.headers.get("location")!;
    expect(location).toBe(expected);
    expect(location.startsWith("/")).toBe(true);
    expect(location.startsWith("//")).toBe(false);
    expect(() => new URL(location)).toThrow(TypeError);
    expect(new URL(location, "http://192.168.0.5:3000").host).toBe("192.168.0.5:3000");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.cookies.get("giljabi_dev_user")).toMatchObject({ value: "student", path: "/", maxAge: 604800 });
  });

  test("개발용 콜백은 코드·next를 사용하지 않고 홈으로 돌아간다", async () => {
    const response = await callback(new Request("http://localhost:3000/api/auth/callback?code=fake&next=/plan"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.cookies.getAll()).toEqual([]);
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });
});

describe("개발용 인증 차단", () => {
  test.each([
    ["production", undefined], ["development", "1"], ["test", undefined],
  ] as const)("%s, VERCEL=%s에서는 관리자 쿠키도 무시하고 API는 503이다", async (nodeEnv, vercel) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL", vercel);
    mocks.cookieJar.set("giljabi_dev_user", "admin");
    expect(await getDevUserRole()).toBeNull();
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    for (const response of [
      await login(new Request("http://localhost:3000/api/auth/login?as=admin")),
      await callback(new Request("http://localhost:3000/api/auth/callback")),
      await logout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" })),
      await me(),
    ]) {
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "서버 설정이 아직 없어요" });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect(mocks.cookieGet).not.toHaveBeenCalled();
    expect(mocks.createServerClient).not.toHaveBeenCalled();
  });

  test("실제 키가 있으면 가짜 관리자 쿠키 대신 Supabase 인증과 관리자 행을 사용한다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fake-project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key");
    mocks.cookieJar.set("giljabi_dev_user", "admin");
    expect(await getDevUserRole()).toBeNull();
    expect(await getCurrentUserId()).toBeNull();
    expect(await isCurrentUserAdmin()).toBe(false);
    expect(await (await me()).json()).toEqual({ loggedIn: false, isAdmin: false });

    mocks.auth.getUser.mockResolvedValue({ data: { user: { id: "fake-supabase-user" } }, error: null });
    expect(await getCurrentUserId()).toBe("fake-supabase-user");
    expect(await (await me()).json()).toEqual({ loggedIn: true, isAdmin: false });
    mocks.maybeSingle.mockResolvedValue({ data: { user_id: "fake-supabase-user" }, error: null });
    expect(await isCurrentUserAdmin()).toBe(true);
    expect(mocks.from).toHaveBeenCalledWith("admins");
    expect(mocks.eq).toHaveBeenCalledWith("user_id", "fake-supabase-user");

    const response = await login(new Request("http://localhost:3000/api/auth/login?as=admin"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/fake-oauth");
    expect(response.cookies.getAll()).toEqual([]);
    expect(mocks.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google", options: { redirectTo: "http://localhost:3000/api/auth/callback?next=%2F" },
    });
    await callback(new Request("http://localhost:3000/api/auth/callback?code=fake-code"));
    expect(mocks.auth.exchangeCodeForSession).toHaveBeenCalledWith("fake-code");
    const logoutResponse = await logout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }));
    expect(logoutResponse.status).toBe(303);
    expect(mocks.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.cookieGet).not.toHaveBeenCalled();
  });
});
