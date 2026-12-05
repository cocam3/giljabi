"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { AccountStatus } from "@/lib/db/accountView";
import { createAccountStatusStore } from "./accountStatusStore";

const store = createAccountStatusStore();

export function useAccountStatus(): AccountStatus & { retry: () => Promise<AccountStatus> } {
  const account = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    void store.load();
  }, []);
  return { ...account, retry: store.retry };
}
