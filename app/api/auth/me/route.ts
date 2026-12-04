import { connection, NextResponse } from "next/server";
import { getCurrentUserId, isCurrentUserAdmin } from "@/lib/db/auth";
import { getBackendMode } from "@/lib/db/mode";

export async function GET() {
  // 환경변수가 없는 빌드에서도 503 응답을 정적으로 저장하지 않는다.
  await connection();
  const headers = { "Cache-Control": "no-store" };
  const mode = getBackendMode();
  if (mode === "none") {
    return NextResponse.json({ error: "서버 설정이 아직 없어요" }, { status: 503, headers });
  }

  const loggedIn = (await getCurrentUserId()) !== null;
  const isAdmin = loggedIn && await isCurrentUserAdmin();
  return NextResponse.json({ loggedIn, isAdmin, ...(mode === "dev" ? { devMode: true } : {}) }, { headers });
}
