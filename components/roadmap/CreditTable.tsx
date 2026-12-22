"use client";

import type { Track } from "@/lib/data/schemas";
import { creditTableRows } from "@/lib/roadmap/checkView";
import type { TrackCreditSummary } from "@/lib/rules";

export default function CreditTable({ summary, track }: { summary: TrackCreditSummary; track: Track | undefined }) {
  const rows = creditTableRows(summary);
  const title = track?.name ?? summary.trackId;

  return (
    <section className="min-w-0">
      <h3 className="font-semibold">{title}</h3>
      {rows ? (
        <table className="mt-2 w-full table-fixed text-sm">
          <caption className="sr-only">{title} 이수구분별 학점</caption>
          <thead>
            <tr>
              <th scope="col" className="text-left">이수구분</th>
              <th scope="col" className="text-left">완료</th>
              <th scope="col" className="text-left">계획 포함</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className="text-left">{row.label}</th>
                {row.completed === null ? (
                  <td colSpan={2} className="break-words">아직 데이터가 없어요</td>
                ) : (
                  <>
                    <td>{row.completed}학점</td>
                    <td>{row.withPlanned}학점</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>이 트랙의 교육과정 데이터가 아직 없어요</p>
      )}
    </section>
  );
}
