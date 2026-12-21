"use client";

import Link from "next/link";
import type { ProgressView } from "@/lib/roadmap/checkView";
import type { CreditPair } from "@/lib/rules";

export default function ProgressBars({ total, progress, checkHref }: {
  total: CreditPair;
  progress?: ProgressView;
  checkHref?: string;
}) {
  return (
    <section aria-label="로드맵 진행 정보" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
      <div>
        <h2 className="text-sm font-semibold">졸업학점</h2>
        <p className="mt-1 text-sm">완료 {total.completed}학점 · 계획 포함 {total.withPlanned}학점</p>
        <p className="text-xs text-slate-600">
          {progress?.graduationCredits ?? "필요 학점은 졸업요건 계산이 준비되면 보여요"}
        </p>
      </div>
      <div>
        <h2 className="text-sm font-semibold">비교과 포인트</h2>
        <p className="mt-1 text-sm text-slate-600">비교과 포인트 규정 데이터 준비 중</p>
      </div>
      <div>
        <h2 className="text-sm font-semibold">로드맵 진행률</h2>
        <p className="mt-1 text-sm text-slate-600">{progress?.roadmapItems ?? "준비 중"}</p>
      </div>
      {checkHref && (
        <div className="sm:col-span-3 sm:flex sm:justify-end">
          <Link
            href={checkHref}
            className="inline-flex min-h-11 items-center text-sm text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            졸업요건 자세히 보기
          </Link>
        </div>
      )}
    </section>
  );
}
