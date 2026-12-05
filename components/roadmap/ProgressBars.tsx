"use client";

import type { CreditPair } from "@/lib/rules";

export default function ProgressBars({ total }: { total: CreditPair }) {
  return <section aria-label="로드맵 진행 정보" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
    <div><h2 className="text-sm font-semibold">졸업학점</h2><p className="mt-1 text-sm">완료 {total.completed}학점 · 계획 포함 {total.withPlanned}학점</p><p className="text-xs text-slate-600">필요 학점은 졸업요건 계산이 준비되면 보여요</p></div>
    <div><h2 className="text-sm font-semibold">비교과 포인트</h2><p className="mt-1 text-sm text-slate-600">비교과 포인트 규정 데이터 준비 중</p></div>
    <div><h2 className="text-sm font-semibold">로드맵 진행률</h2><p className="mt-1 text-sm text-slate-600">준비 중</p></div>
  </section>;
}
