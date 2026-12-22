"use client";

import Link from "next/link";
import type { Requirement } from "@/lib/data/schemas";
import type { RequirementCardView as View } from "@/lib/roadmap/checkView";
import type { CoursePanelRow } from "@/lib/roadmap/panel";
import { requirementNoteText, type RequirementJudgement } from "@/lib/roadmap/checkView";
import type { TermKey } from "@/lib/roadmap/terms";
import FillCourseList from "./FillCourseList";

export default function RequirementCard({ view, row, found, shortage, fillRows, terms, targetTerm, onTargetTerm, onAdd, duplicateMessage, errorMessage, roadmapHref }: {
  view: View;
  row: Requirement;
  found: RequirementJudgement | null;
  shortage: string | null;
  fillRows: CoursePanelRow[];
  terms: { term: TermKey; label: string }[];
  targetTerm: TermKey;
  onTargetTerm: (term: TermKey) => void;
  onAdd: (course: CoursePanelRow) => void;
  duplicateMessage: string | null;
  errorMessage: string | null;
  roadmapHref: string;
}) {
  const note = requirementNoteText(row, found);
  return (
    <li className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="font-semibold">{view.title}</h3>
      <p className="mt-2">{view.requiredText}</p>
      {view.earnedText && <p>{view.earnedText}</p>}
      <p className="font-semibold">{view.statusText}</p>
      {(found?.status === "short" || found?.status === "risk") && (
        <FillCourseList
          id={row.rule_id}
          courses={fillRows}
          shortage={shortage}
          terms={terms}
          targetTerm={targetTerm}
          onTargetTerm={onTargetTerm}
          onAdd={onAdd}
          duplicateMessage={duplicateMessage}
          errorMessage={errorMessage}
        />
      )}
      {found?.status === "risk" && (
        <Link href={roadmapHref} className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
          계획 다시 짜기
        </Link>
      )}
      <p className="mt-3 break-words text-xs text-slate-600">
        <a
          className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-emerald-700"
          href={row.source}
          target="_blank"
          rel="noreferrer"
        >
          출처
        </a>
        {" · 기준일 "}{row.as_of}{note ? ` · ${note}` : ""}
      </p>
    </li>
  );
}
