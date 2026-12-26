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
    <li className={`min-w-0 break-words rounded-md border border-line border-l-4 bg-white p-5 ${statusEdge(found?.status ?? null)}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-extrabold text-ink">{view.title}</h3>
        <span className={`shrink-0 rounded-sm px-2 py-1 text-xs font-bold ${statusBadge(found?.status ?? null)}`}>{view.statusText}</span>
      </div>
      <p className="mt-2 text-sm text-ink-muted">{view.requiredText}</p>
      {view.earnedText && <p className="text-sm text-ink">{view.earnedText}</p>}
      {found?.earned && <RequirementBar earned={found.earned} required={Number(row.value)} />}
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
        <Link href={roadmapHref} className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
          계획 다시 짜기
        </Link>
      )}
      <p className="mt-3 break-words text-xs text-slate-600">
        <a
          className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-hsu-700"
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

function statusBadge(status: RequirementJudgement["status"]): string {
  if (status === "met") return "bg-brand text-white";
  if (status === "planned") return "bg-hsu-100 text-hsu-900";
  if (status === "short") return "bg-pink-50 text-pink-700";
  if (status === "risk") return "bg-amber-100 text-amber-900";
  return "bg-slate-100 text-slate-600";
}

function statusEdge(status: RequirementJudgement["status"]): string {
  if (status === "met") return "border-l-brand";
  if (status === "planned") return "border-l-hsu-300";
  if (status === "short") return "border-l-hsu-pink";
  if (status === "risk") return "border-l-amber-400";
  return "border-l-slate-300";
}

function RequirementBar({ earned, required }: { earned: { completed: number; withPlanned: number }; required: number }) {
  if (!Number.isFinite(required)) return null;
  const done = required <= 0 ? 100 : Math.min(100, (earned.completed / required) * 100);
  const plan = required <= 0 ? 0 : Math.min(100 - done, Math.max(0, ((earned.withPlanned - earned.completed) / required) * 100));
  return (
    <div aria-hidden="true" className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-brand" style={{ width: `${done}%` }} />
      <div className="h-full bg-hsu-300" style={{ width: `${plan}%` }} />
    </div>
  );
}
