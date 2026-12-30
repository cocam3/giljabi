// 기존 id 필드에 저장하는 예시 표시. 제목을 고쳐도 유지하며 별도 스키마는 추가하지 않는다.
export const DEMO_ROADMAP_ID = "giljabi-local-demo-v1";

export function isDemoRoadmapId(id: string | undefined): boolean {
  return id === DEMO_ROADMAP_ID;
}
