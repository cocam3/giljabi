import { Suspense } from "react";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import PageTitle from "@/components/layout/PageTitle";
import CheckScreen from "@/components/roadmap/CheckScreen";

export default function CheckPage({ params }: { params: Promise<{ roadmapId: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">불러오는 중…</main>}>
      <CheckContent params={params} />
    </Suspense>
  );
}

async function CheckContent({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const rules = await loadPlanRules();

  return (
    <main>
      <PageTitle as="p" title="졸업요건 확인" crumbs={[{ label: "짜다", href: "/plan" }, { label: "로드맵 편집", href: `/plan/${encodeURIComponent(roadmapId)}` }, { label: "졸업요건" }]} />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <CheckScreen
        roadmapId={roadmapId}
        courses={rules.ok ? rules.data.courses : []}
        microDegrees={rules.ok ? rules.data.micro_degrees : []}
        tracks={rules.ok ? rules.data.tracks : []}
        requirements={rules.ok ? rules.data.requirements : []}
        rulesMissing={!rules.ok}
      />
      </div>
    </main>
  );
}
