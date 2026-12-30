"use client";

import type { Track } from "@/lib/data/schemas";
import { creditTableRows } from "@/lib/roadmap/checkView";
import type { TrackCreditSummary } from "@/lib/rules";

export default function CreditTable({ summary, track }: { summary: TrackCreditSummary; track: Track | undefined }) {
  const rows = creditTableRows(summary);
  const title = track?.name ?? summary.trackId;

  return (
    <section className="min-w-0 rounded-md border border-line bg-white p-4 sm:p-5">
      <h3 className="text-sm font-bold text-brand">{title}</h3>
      {rows ? (
        <table className="mt-3 w-full table-fixed text-sm">
          <caption className="sr-only">{title} 이수구분별 학점</caption>
          <thead>
            <tr>
              <th scope="col" className="w-1/2 px-3 py-2 text-left">이수구분</th>
              <th scope="col" className="px-3 py-2 text-right">완료</th>
              <th scope="col" className="px-3 py-2 text-right">계획 포함</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-line">
                <th scope="row" className="px-3 py-2 text-left font-normal">{row.label}</th>
                {row.completed === null ? (
                  <td colSpan={2} className="break-words px-3 py-2 text-right text-ink-muted">아직 데이터가 없어요</td>
                ) : (
                  <>
                    <td className="px-3 py-2 text-right tabular-nums">{row.completed}학점</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{row.withPlanned}학점</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">이 트랙의 교육과정 데이터가 아직 없어요</p>
      )}
    </section>
  );
}
