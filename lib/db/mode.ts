import { getSupabaseEnv } from "./env";

export function getBackendMode(): "supabase" | "dev" | "none" {
  if (getSupabaseEnv()) return "supabase";
  if (process.env.NODE_ENV === "development" && !process.env.VERCEL) return "dev";
  return "none";
}
