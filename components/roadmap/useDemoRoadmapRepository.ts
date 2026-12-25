"use client";

import { useMemo } from "react";
import { useLocalRoadmapRepository, useRoadmapRepository } from "./useRoadmapRepository";
import { isDemoRoadmapId, readDemoProfile } from "./demoRoadmap";

// 일반 로드맵의 저장소 선택은 기존 훅에 맡기고, 예시만 기기 저장소로 고정한다.
export function useDemoRoadmapRepository(roadmapId: string) {
  const repository = useRoadmapRepository();
  const local = useLocalRoadmapRepository();
  const demoRepository = useMemo(() => local ? {
    ...local,
    getProfile: async () => readDemoProfile(),
  } : null, [local]);
  return isDemoRoadmapId(roadmapId) ? demoRepository : repository;
}
