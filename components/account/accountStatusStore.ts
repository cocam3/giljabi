import { z } from "zod";
import { meResponseToStatus, type AccountStatus } from "@/lib/db/accountView";

const loading: AccountStatus = { status: "loading", isAdmin: false, devMode: false };
const notConfiguredSchema = z.object({ error: z.literal("서버 설정이 아직 없어요") });

// 훅마다 따로 상태를 두지 않아 재시도 결과가 저장소 선택에도 함께 반영된다.
export function createAccountStatusStore(fetchFn: typeof fetch = (...args) => fetch(...args)) {
  let snapshot = loading;
  let sharedRequest: Promise<AccountStatus> | null = null;
  let successfulStatus: AccountStatus | null = null;
  const listeners = new Set<() => void>();

  function load(retry = false): Promise<AccountStatus> {
    if (sharedRequest) return sharedRequest;
    if (successfulStatus && !retry) return Promise.resolve(successfulStatus);
    sharedRequest = Promise.resolve().then(async () => {
      let result: AccountStatus;
      try {
        const response = await fetchFn("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
        const body: unknown = await response.json();
        result = meResponseToStatus(response.ok ? body : null);
        // 단순 503만으로는 프록시·일시 장애와 설정 누락을 구분할 수 없다.
        if (response.status === 503 && notConfiguredSchema.safeParse(body).success) {
          result = { ...result, unavailableReason: "notConfigured" };
        }
      } catch { result = meResponseToStatus(null); }
      successfulStatus = result.status === "unavailable" ? null : result;
      sharedRequest = null;
      snapshot = result;
      listeners.forEach((listener) => listener());
      return result;
    });
    return sharedRequest;
  }

  return {
    load,
    retry: () => load(true),
    getSnapshot: () => snapshot,
    getServerSnapshot: () => loading,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
