"use client";

import { useEffect, useState } from "react";
import { createLocalRepository, type LocalRoadmapRepository } from "@/lib/roadmap";
import { createApiRepository } from "@/lib/db/apiRepository";
import { useAccountStatus } from "@/components/account/useAccountStatus";

let sharedRepository: LocalRoadmapRepository | null = null;
let accountRepository: LocalRoadmapRepository | null = null;

export function useLocalRoadmapRepository(): LocalRoadmapRepository | null {
  const [repository, setRepository] = useState<LocalRoadmapRepository | null>(null);
  useEffect(() => {
    sharedRepository ??= createLocalRepository();
    const currentRepository = sharedRepository;
    queueMicrotask(() => setRepository(currentRepository));
  }, []);
  return repository;
}

export function useRoadmapRepository(): LocalRoadmapRepository | null {
  const { status } = useAccountStatus();
  const localRepository = useLocalRoadmapRepository();
  const [repository, setRepository] = useState<LocalRoadmapRepository | null>(null);
  useEffect(() => {
    if (status !== "loggedIn") return;
    accountRepository ??= {
      ...createApiRepository(),
      getLoadReport: () => ({ recovered: false, droppedRoadmaps: 0 }),
    };
    const currentRepository = accountRepository;
    queueMicrotask(() => setRepository(currentRepository));
  }, [status]);
  if (status === "loading") return null;
  return status === "loggedIn" ? repository : localRepository;
}
