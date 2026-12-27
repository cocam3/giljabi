import { isDemoRoadmapId } from "./demoRoadmap";

export default function LocalDemoDataBanner({ roadmapId }: { roadmapId: string }) {
  if (!isDemoRoadmapId(roadmapId)) return null;
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-900">
      예시 데이터로 보는 중
    </div>
  );
}
