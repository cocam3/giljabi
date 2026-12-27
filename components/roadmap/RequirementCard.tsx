"use client";

import Link from "next/link";
import type { Course } from "@/lib/data/schemas";
import type { RequirementCardView as View } from "@/lib/roadmap/checkView";
import type { CoursePanelRow } from "@/lib/roadmap/panel";
import { judgementReasonView, type CreditRequirement, type RequirementJudgement } from "@/lib/roadmap/checkView";
import type { Roadmap } from "@/lib/roadmap/schema";
import type { CreditSummary } from "@/lib/rules";
import type { TermKey } from "@/lib/roadmap/terms";
import FillCourseList from "./FillCourseList";
import JudgementReason from "./JudgementReason";

export default function RequirementCard({ view, row, found, summary, roadmap, courses, shortage, fillRows, terms, targetTerm, onTargetTerm, onAdd, duplicateMessage, errorMessage, roadmapHref }: {
  view: View;
  row: CreditRequirement;
  found: RequirementJudgement | null;
  summary: CreditSummary;
  roadmap: Roadmap;
  courses: readonly Course[];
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
  const reason = judgementReasonView(row, found, summary, roadmap, courses);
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
      <JudgementReason reason={reason} />
    </li>
  );
}
