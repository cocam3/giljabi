"use client";

import { useEffect, useState } from "react";
import { meResponseToStatus, type AccountStatus } from "@/lib/db/accountView";

const loading: AccountStatus = { status: "loading", isAdmin: false, devMode: false };
let sharedRequest: Promise<AccountStatus> | null = null;

function loadStatus() {
  sharedRequest ??= fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
    .then(async (response) => meResponseToStatus(response.ok ? await response.json() : null))
    .catch(() => meResponseToStatus(null));
  return sharedRequest;
}

export function useAccountStatus(): AccountStatus {
  const [account, setAccount] = useState(loading);
  useEffect(() => {
    let active = true;
    void loadStatus().then((result) => { if (active) setAccount(result); });
    return () => { active = false; };
  }, []);
  return account;
}
