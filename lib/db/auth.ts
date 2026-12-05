import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { DEV_USER_IDS, getDevUserRole } from "./devAuth";
import { getBackendMode } from "./mode";
import { createSupabaseServerClient } from "./server";

export async function getCurrentUserId(): Promise<string | null> {
  const mode = getBackendMode();
  if (mode === "none") return null;
  if (mode === "dev") {
    const role = await getDevUserRole();
    return role ? DEV_USER_IDS[role] : null;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  return error ? null : data.user?.id ?? null;
}

export async function isCurrentUserAdmin(): Promise<boolean> {
  if (getBackendMode() === "dev") return await getDevUserRole() === "admin";

  const userId = await getCurrentUserId();
  if (!userId) return false;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return false;

  const { data, error } = await supabase
    .from("admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

export function safeNextPath(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  // URL 해석 과정에서 제거되는 제어문자로 // 검사를 우회하지 못하게 한다.
  if (Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return "/";
  }
  return value;
}
