import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";

// Route Handler는 응답에 사용할 headers를 넘겨 쿠키 쓰기를 활성화한다.
// Server Component의 조회는 읽기 전용이며, 세션 갱신은 proxy가 맡는다.
export async function createSupabaseServerClient(responseHeaders?: Headers) {
  const env = getSupabaseEnv();
  if (!env) return null;

  const cookieStore = await cookies();
  const cookieMethods: CookieMethodsServer = {
    getAll: () => cookieStore.getAll(),
  };
  if (responseHeaders) {
    cookieMethods.setAll = (cookiesToSet, headers) => {
      for (const { name, value, options } of cookiesToSet) {
        cookieStore.set(name, value, options);
      }
      for (const [name, value] of Object.entries(headers)) {
        responseHeaders.set(name, value);
      }
    };
  }

  return createServerClient(env.url, env.anonKey, { cookies: cookieMethods });
}
