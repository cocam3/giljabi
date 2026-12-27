"use client";

import type { ProgressView } from "@/lib/roadmap/checkView";
import type { CreditPair } from "@/lib/rules";

export default function ProgressBars({ total, progress, ratios = null, items = null }: {
  total: CreditPair;
  progress?: ProgressView;
  /** 졸업학점 대비 비율(0~1). 판정할 수 없으면 null */
  ratios?: { completedRatio: number; plannedRatio: number } | null;
  items?: { done: number; total: number } | null;
  /** 예전 호출과 맞추려고 받기만 한다. 편집 화면 위 [졸업요건 판정 보기] 버튼이 같은 일을 한다 */
  checkHref?: string;
}) {
  const itemRatio = items && items.total > 0 ? items.done / items.total : null;
  return (
    <section aria-label="로드맵 진행 정보" className="grid grid-cols-2 divide-x divide-line overflow-hidden rounded-md border border-line bg-white">
      <div className="p-3 sm:p-4">
        <h2 className="text-sm font-bold text-brand">졸업학점</h2>
        <p className="mt-1 text-2xl font-extrabold text-ink sm:mt-2 sm:text-3xl">{total.withPlanned}<span className="ml-1 text-sm font-bold text-ink-muted sm:text-base">학점 계획</span></p>
        <p className="mt-1 text-xs text-ink-muted sm:text-sm">완료 {total.completed}학점</p>
        {ratios && <Bar completed={ratios.completedRatio} planned={ratios.plannedRatio} label="졸업학점 달성률" />}
        <p className="mt-2 hidden text-xs text-ink-muted sm:block">
          {progress?.graduationCredits ?? "필요 학점은 졸업요건 계산이 준비되면 보여요"}
        </p>
      </div>
      <div className="p-3 sm:p-4">
        <h2 className="text-sm font-bold text-brand">로드맵 진행률</h2>
        {itemRatio !== null && <p className="mt-1 text-2xl font-extrabold text-ink sm:mt-2 sm:text-3xl">{Math.round(itemRatio * 100)}%</p>}
        <p className="mt-1 text-xs text-ink-muted sm:text-sm">{progress?.roadmapItems ?? "준비 중"}</p>
        {itemRatio !== null && <Bar completed={itemRatio} planned={itemRatio} label="로드맵 항목 완료율" />}
      </div>
    </section>
  );
}

function Bar({ completed, planned, label }: { completed: number; planned: number; label: string }) {
  const done = Math.min(100, Math.max(0, completed * 100));
  const plan = Math.min(100 - done, Math.max(0, (planned - completed) * 100));
  return (
    <div role="img" aria-label={`${label}: 완료 ${Math.round(done)}%, 계획 포함 ${Math.round(done + plan)}%`} className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-brand" style={{ width: `${done}%` }} />
      <div className="h-full bg-hsu-300" style={{ width: `${plan}%` }} />
    </div>
  );
}
