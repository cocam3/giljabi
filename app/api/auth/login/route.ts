import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/db/auth";
import { DEV_USER_COOKIE_NAME, DEV_USER_COOKIE_OPTIONS } from "@/lib/db/devAuth";
import { getBackendMode } from "@/lib/db/mode";
import { createSupabaseServerClient } from "@/lib/db/server";
import { resetDemoMemoryStore } from "@/lib/db/memoryRepository";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (getBackendMode() === "dev") {
    // 개발 서버의 request.url 호스트에 의존하지 않고 접속 중인 사이트 안에서 이동한다.
    // 헤더 값은 ASCII 만 되므로 한글·공백 같은 글자만 퍼센트 인코딩한다 (슬래시는 더하지 않으므로 // 가 생기지 않음).
    headers.set("Location", safeNextPath(url.searchParams.get("next")).replace(/[^\x21-\x7e]+/gu, (part) => encodeURIComponent(part)));
    const response = new NextResponse(null, { status: 302, headers });
    const requestedRole = url.searchParams.get("as");
    const role = requestedRole === "demo" ? "demo" : requestedRole === "admin" ? "admin" : "student";
    if (role === "demo") await resetDemoMemoryStore();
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
