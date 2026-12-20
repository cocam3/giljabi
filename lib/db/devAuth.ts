import { cookies } from "next/headers";
import { getBackendMode } from "./mode";

export const DEV_USER_IDS = {
  student: "00000000-0000-4000-8000-000000000001",
  admin: "00000000-0000-4000-8000-000000000002",
  demo: "00000000-0000-4000-8000-000000000003",
} as const;

export const DEV_USER_COOKIE_NAME = "giljabi_dev_user";
export const DEV_USER_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60,
  secure: false,
} as const;

export async function getDevUserRole(): Promise<keyof typeof DEV_USER_IDS | null> {
  // 실제 로그인·배포 환경에서는 개발용 쿠키를 읽지도 않는다.
  if (getBackendMode() !== "dev") return null;
  const value = (await cookies()).get(DEV_USER_COOKIE_NAME)?.value;
  return value === "student" || value === "admin" || value === "demo" ? value : null;
}
