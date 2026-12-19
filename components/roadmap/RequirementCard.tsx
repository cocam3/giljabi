"use client";

import type { Requirement } from "@/lib/data/schemas";
import type { RequirementCardView as View } from "@/lib/roadmap/checkView";

export default function RequirementCard({ view, row }: { view: View; row: Requirement }) {
  return (
    <li className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="font-semibold">{view.title}</h3>
      <p className="mt-2">{view.requiredText}</p>
      {view.earnedText && <p>{view.earnedText}</p>}
      <p className="font-semibold">{view.statusText}</p>
      <p className="mt-3 break-words text-xs text-slate-600">
        <a
          className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-emerald-700"
          href={row.source}
          target="_blank"
          rel="noreferrer"
        >
          출처
        </a>
        {" · 기준일 "}{row.as_of}{row.note ? ` · ${row.note}` : ""}
      </p>
    </li>
  );
}
