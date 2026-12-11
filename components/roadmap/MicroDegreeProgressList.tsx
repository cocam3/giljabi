"use client";

import type { microDegreeRows } from "@/lib/roadmap/checkView";

type MicroDegreeRow = ReturnType<typeof microDegreeRows>[number];

export default function MicroDegreeProgressList({ rows }: { rows: MicroDegreeRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">마이크로디그리</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {rows.map((row) => (
          <li key={row.mdId} className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold">{row.name}</h3>
            <p>{row.earnedText}</p>
            <p>{row.requiredText}</p>
            {row.needsApplication && <p>신청해야 인정돼요</p>}
            {row.source && <a href={row.source} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">{row.needsApplication ? "신청 방법 보기" : "출처"}</a>}
          </li>
        ))}
      </ul>
    </section>
  );
}
