import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/db/env";
import { loadRulesWithDevFallback, RulesValidationError } from "@/lib/data";

let deployedTrackIds: ReadonlySet<string> | undefined;

// Cache Components가 응답을 스트리밍하기 전에 트랙 주소의 HTTP 상태를 정한다.
async function trackStatus(pathname: string): Promise<number> {
  const match = /^\/tracks\/([^/]+)\/?$/.exec(pathname);
  if (!match) return 200;
  try {
    const id = decodeURIComponent(match[1]);
    const trackIds = deployedTrackIds ?? new Set(
      (await loadRulesWithDevFallback()).data.tracks.map((track) => track.track_id),
    );
    if (process.env.NODE_ENV === "production") deployedTrackIds = trackIds;
    return trackIds.has(id) ? 200 : 404;
  } catch (error) {
    if (error instanceof URIError) return 400;
    // 학교 데이터 오류는 페이지에서 안내한다.
    if (error instanceof RulesValidationError) return 200;
    throw error;
  }
}

export async function proxy(request: NextRequest) {
  const status = await trackStatus(request.nextUrl.pathname);
  // 동적 페이지의 정적 셸은 상태를 200으로 덮어쓴다. 없는 트랙은 미리 렌더한 404로 보낸다.
  const nextResponse = () => status === 404
    ? NextResponse.rewrite(new URL("/tracks/errors/missing", request.url), { request, status })
    : NextResponse.next({ request, status });
  const env = getSupabaseEnv();
  if (!env) return nextResponse();

  const pendingCookies: Parameters<SetAllCookies>[0] = [];
  const responseHeaders = new Headers();
  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        pendingCookies.push(...cookiesToSet);
        for (const [name, value] of Object.entries(headers)) responseHeaders.set(name, value);
      },
    },
  });

  const { error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) {
    console.error("Supabase 세션 갱신 실패:", error.message);
  }
  const response = nextResponse();
  for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
  responseHeaders.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  matcher: [
    "/tracks/:trackId",
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|woff2?|ttf|otf)$).*)",
  ],
};
