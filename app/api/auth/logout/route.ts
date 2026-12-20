import { NextResponse } from "next/server";
import { DEV_USER_COOKIE_NAME, DEV_USER_COOKIE_OPTIONS } from "@/lib/db/devAuth";
import { getBackendMode } from "@/lib/db/mode";
import { createSupabaseServerClient } from "@/lib/db/server";

export async function POST(request: Request) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (getBackendMode() === "dev") {
    headers.set("Location", "/");
    const response = new NextResponse(null, { status: 303, headers });
    response.cookies.set(DEV_USER_COOKIE_NAME, "", { ...DEV_USER_COOKIE_OPTIONS, maxAge: 0 });
    return response;
  }

  const supabase = await createSupabaseServerClient(headers);
  if (!supabase) {
    return NextResponse.json({ error: "서버 설정이 아직 없어요" }, { status: 503, headers });
  }

  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error("Supabase 로그아웃 실패:", error.message);
    return NextResponse.json({ error: "로그아웃하지 못했어요" }, { status: 500, headers });
  }
  return NextResponse.redirect(new URL("/", request.url), { status: 303, headers });
}
