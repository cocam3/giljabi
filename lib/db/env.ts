import { z } from "zod";

const supabaseEnvSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  anonKey: z.string().trim().min(1),
});

export function getSupabaseEnv(): { url: string; anonKey: string } | null {
  // Next.js가 브라우저 번들에 공개 값을 넣을 수 있도록 직접 참조한다.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return supabaseEnvSchema.parse({ url, anonKey });
}
