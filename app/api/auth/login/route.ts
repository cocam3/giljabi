import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/db/auth";
import { DEV_USER_COOKIE_NAME, DEV_USER_COOKIE_OPTIONS } from "@/lib/db/devAuth";
import { getBackendMode } from "@/lib/db/mode";
import { createSupabaseServerClient } from "@/lib/db/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (getBackendMode() === "dev") {
    const response = NextResponse.redirect(new URL(safeNextPath(url.searchParams.get("next")), url.origin), {
      status: 302, headers,
    });
    const role = url.searchParams.get("as") === "admin" ? "admin" : "student";
    response.cookies.set(DEV_USER_COOKIE_NAME, role, DEV_USER_COOKIE_OPTIONS);
    return response;
  }

  const supabase = await createSupabaseServerClient(headers);
  if (!supabase) {
    return NextResponse.json({ error: "서버 설정이 아직 없어요" }, { status: 503, headers });
  }

  const callbackUrl = new URL("/api/auth/callback", url.origin);
  callbackUrl.searchParams.set("next", safeNextPath(url.searchParams.get("next")));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl.toString() },
  });
  if (error || !data.url) {
    console.error("Supabase 로그인 시작 실패:", error?.message ?? "로그인 주소 없음");
    return NextResponse.redirect(new URL("/?login=failed", url.origin), { status: 302, headers });
  }
  return NextResponse.redirect(data.url, { status: 302, headers });
}
