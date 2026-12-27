import type { Course } from "@/lib/data/schemas";
import type { PublicRoadmap, PublicRoadmapItem } from "@/lib/db/publicRoadmaps";
import { coursesToCheck } from "@/lib/db/publicRoadmapView";
import { TERM_ORDER, isSeasonalTerm } from "@/lib/roadmap/terms";
import { termLabel } from "@/lib/roadmap/view";

const labels: Record<PublicRoadmapItem["kind"], string> = { course: "교과", otherCourse: "기타 과목", extracurricular: "비교과", academic: "학사제도", external: "교외활동" };

export default function PublicRoadmapTerms({ source, courses, rulesMissing }: { source: PublicRoadmap; courses: Course[]; rulesMissing: boolean }) {
  const missing = new Set(coursesToCheck(source, courses));
  const terms = TERM_ORDER.filter((term) => !isSeasonalTerm(term) || source.showSeasonal || source.items.some((item) => item.term === term));
  return <section aria-labelledby="public-terms-heading" className="grid min-w-0 gap-3">
    <h2 id="public-terms-heading" className="text-lg font-semibold">학기 로드맵</h2>
    {!rulesMissing && missing.size > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">확인 필요 · 학교 데이터에서 찾지 못한 교과 {missing.size}개예요. 가져와도 항목은 남아요.</p>}
    <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
      {terms.map((term) => <section key={term} aria-labelledby={`public-term-${term}`} className="min-w-0 rounded-md border border-slate-200 bg-slate-50 p-3">
        <h3 id={`public-term-${term}`} className="mb-3 font-semibold">{termLabel(term)}</h3>
        {source.items.some((item) => item.term === term) ? <ul className="grid min-w-0 gap-2">
          {source.items.filter((item) => item.term === term).map((item, index) => <li key={index} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 [overflow-wrap:anywhere]">
            <p className="text-xs text-slate-600">{labels[item.kind]}</p><p className="mt-1 text-sm font-medium">{item.name}</p>
            {!rulesMissing && item.kind === "course" && missing.has(item) && <p className="mt-1 text-xs text-amber-800">확인 필요</p>}
          </li>)}
        </ul> : <p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-500">아직 항목이 없어요</p>}
      </section>)}
    </div>
  </section>;
}
