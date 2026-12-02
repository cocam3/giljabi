import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/db/env";

export async function proxy(request: NextRequest) {
  const env = getSupabaseEnv();
  if (!env) return NextResponse.next();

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
  const response = NextResponse.next({ request });
  for (const { name, value, options } of pendingCookies) response.cookies.set(name, value, options);
  responseHeaders.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|woff2?|ttf|otf)$).*)",
  ],
};
