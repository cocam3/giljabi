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
  const status = found?.status ?? null;
  const needsFill = status === "short" || status === "risk";
  // 1트랙만 있는 로드맵에서 총학점에는 계획이 있는데 전공은 0학점이면, 넣은 과목이 그 트랙 교육과정 밖이라는 뜻이다.
  // 2트랙이 있으면 전공 카드는 두 트랙 중 더 모자란 쪽 기준이라 이 설명이 틀릴 수 있어 보이지 않는다 (2junewoo #137 리뷰).
  const majorZero = row.type === "전공" && !roadmap.track2Id && found?.earned?.withPlanned === 0 && summary.total.withPlanned > 0;
  return (
    <li className={`min-w-0 break-words rounded-md border border-line border-l-4 bg-white p-4 sm:p-5 ${statusEdge(status)}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-extrabold text-ink">{view.title}</h3>
        <span className={`shrink-0 rounded-sm px-2 py-1 text-xs font-bold ${statusBadge(status)}`}>{view.statusText}</span>
      </div>
      {found?.earned && Number.isFinite(row.value) && (
        <p aria-hidden="true" className="mt-2 flex items-baseline gap-1.5 text-ink">
          <span className="text-sm font-bold text-ink-muted">계획 포함</span>
          <span className="text-3xl font-extrabold tabular-nums">{found.earned.withPlanned}</span>
          <span className="text-sm font-bold text-ink-muted">/ {row.value}{row.type === "비교과" ? "포인트" : "학점"}</span>
        </p>
      )}
      <p className="mt-1 text-sm text-ink-muted">{view.requiredText}{view.earnedText ? ` · ${view.earnedText}` : ""}</p>
      {found?.earned && <RequirementBar earned={found.earned} required={row.value} />}
      {needsFill && shortage && <p className="mt-2 font-extrabold text-hsu-pink">{shortage}</p>}
      {majorZero && (
        <p className="mt-2 rounded-md bg-warn-soft p-3 text-sm text-warn">
          넣은 과목이 이 트랙 교육과정에 없어서 전공 학점에 들어가지 않았어요. 아래 [채울 과목 보기]에서 이 트랙 과목을 골라 넣어 보세요.
        </p>
      )}
      {needsFill && (
        <details className="mt-3 rounded-md border border-line bg-page px-3 open:pb-3">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-bold text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            채울 과목 보기 ({fillRows.length}개)
          </summary>
          <FillCourseList
            id={row.rule_id}
            courses={fillRows}
            shortage={null}
            terms={terms}
            targetTerm={targetTerm}
            onTargetTerm={onTargetTerm}
            onAdd={onAdd}
            duplicateMessage={duplicateMessage}
            errorMessage={errorMessage}
          />
        </details>
      )}
      {status === "risk" && (
        <Link href={roadmapHref} className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
          계획 다시 짜기
        </Link>
      )}
      <JudgementReason reason={reason} />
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
    <div aria-hidden="true" className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-brand" style={{ width: `${done}%` }} />
      <div className="h-full bg-hsu-300" style={{ width: `${plan}%` }} />
    </div>
  );
}
