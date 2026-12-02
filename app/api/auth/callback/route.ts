import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/db/auth";
import { getBackendMode } from "@/lib/db/mode";
import { createSupabaseServerClient } from "@/lib/db/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (getBackendMode() === "dev") {
    return NextResponse.redirect(new URL("/", url.origin), { status: 302, headers });
  }

  const supabase = await createSupabaseServerClient(headers);
  if (!supabase) {
    return NextResponse.json({ error: "서버 설정이 아직 없어요" }, { status: 503, headers });
  }

  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(safeNextPath(url.searchParams.get("next")), url.origin), {
        status: 302, headers,
      });
    }
    console.error("Supabase 로그인 콜백 실패:", error.message);
  } else {
    console.error("Supabase 로그인 콜백 실패: 인증 코드 없음");
  }
  return NextResponse.redirect(new URL("/?login=failed", url.origin), { status: 302, headers });
}
