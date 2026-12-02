"use client";

import { useEffect, useState } from "react";
import { createLocalRepository, type LocalRoadmapRepository } from "@/lib/roadmap";

let sharedRepository: LocalRoadmapRepository | null = null;

export function useRoadmapRepository() {
  const [repository, setRepository] = useState<LocalRoadmapRepository | null>(null);
  useEffect(() => {
    sharedRepository ??= createLocalRepository();
    const currentRepository = sharedRepository;
    queueMicrotask(() => setRepository(currentRepository));
  }, []);
  return repository;
}
