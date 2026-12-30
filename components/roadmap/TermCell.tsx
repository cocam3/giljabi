"use client";

import type { Profile, Roadmap, RoadmapItem } from "@/lib/roadmap/schema";
import type { CreditPair, CreditSummary } from "@/lib/rules";
import { termStatus, type TermKey } from "@/lib/roadmap/terms";
import { itemsInTerm } from "@/lib/roadmap";
import { termLabel } from "@/lib/roadmap/view";
import ItemCard from "./ItemCard";
import { useDndContext, useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import TermGoalInput from "./TermGoalInput";

export default function TermCell({ term, roadmap, profile, credits, targetTerms, rulesMissing, goal, goalEditable, onGoal, onComplete, onMove, onRemove, onMemo, onCountsFor, onAdd }: {
  term: TermKey; roadmap: Roadmap; profile: Profile | null; credits: CreditSummary; targetTerms: TermKey[];
  goal: string; goalEditable: boolean; onGoal: (term: TermKey, text: string) => Promise<"tooLong" | "lineBreak" | "control" | null>;
  rulesMissing: boolean;
  onComplete: (itemId: string, completed: boolean) => void; onMove: (itemId: string, term: TermKey) => void;
  onRemove: (item: RoadmapItem) => void; onMemo: (itemId: string, memo: string | undefined) => void; onAdd: (term: TermKey, trigger: HTMLButtonElement) => void;
  onCountsFor: (itemId: string, value: "track1" | "track2") => void;
}) {
  const termItems = itemsInTerm(roadmap, term);
  const pair: CreditPair = credits.byTerm[term];
  const status = termStatus(term, profile);
  const seasonalHidden = !roadmap.showSeasonal && (term.endsWith("-S") || term.endsWith("-W"));
  const { setNodeRef, isOver } = useDroppable({ id: `term:${term}`, data: { kind: "term", term } });
  const { over, active } = useDndContext();
  const overData = over?.data.current;
  const activeData = active?.data.current;
  const destinationTerm = overData?.kind === "term" ? overData.term : overData?.kind === "item" ? overData.term : undefined;
  const destination = (activeData?.kind === "item" || activeData?.kind === "new") && destinationTerm === term;
  return <section ref={setNodeRef} aria-labelledby={`term-${term}`} className={`min-w-0 rounded-md border border-t-[3px] p-3 ${isOver || destination ? "border-hsu-600 bg-page ring-2 ring-hsu-600" : status === "current" ? "border-line border-t-brand bg-brand-soft" : "border-line border-t-slate-300 bg-page"}`}>
    <div className="mb-2 grid gap-1">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2"><h3 id={`term-${term}`} className="font-extrabold text-ink">{termLabel(term)}</h3>{status && <p className={status === "current" ? "rounded-sm bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white" : "text-xs text-ink-muted"}>{status === "past" ? "지난 학기" : status === "current" ? "이번 학기" : "앞으로"}</p>}{seasonalHidden && <p className="text-xs text-amber-800">계절학기 항목</p>}</div>
        <button type="button" aria-label={`${termLabel(term)}에 항목 추가`} onClick={(event) => onAdd(term, event.currentTarget)} className="shrink-0 rounded-sm border border-brand bg-white px-2 py-1 text-xs font-bold text-brand hover:bg-brand hover:text-white">＋ 추가</button>
      </div>
      <p className="text-xs text-ink-muted"><span className="text-sm font-extrabold text-ink">{pair.withPlanned}학점</span> (완료 {pair.completed})</p>
    </div>
    {goalEditable && <TermGoalInput key={`${term}:${goal}`} term={term} value={goal} onSave={onGoal} />}
    <SortableContext items={termItems.map((item) => `item:${item.id}`)} strategy={verticalListSortingStrategy}>
    <div className="grid min-w-0 gap-1.5">
      {termItems.length === 0 ? <p className="rounded-md border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-500">여기로 끌어 놓으세요</p> : termItems.map((item) => {
        const credit = credits.items.find((entry) => entry.itemId === item.id);
        return <ItemCard key={item.id} item={item} status={status} credit={credit} rulesMissing={rulesMissing}
          needsCheck={!rulesMissing && credits.needsCheck.some((entry) => entry.itemId === item.id)} shared={!rulesMissing && credits.sharedCourses.some((entry) => entry.itemId === item.id)}
          targetTerms={targetTerms} onComplete={(completed) => onComplete(item.id, completed)} onMove={(toTerm) => onMove(item.id, toTerm)}
          onRemove={() => onRemove(item)} onMemo={(memo) => onMemo(item.id, memo)} onCountsFor={(value) => onCountsFor(item.id, value)} />;
      })}
    </div>
    </SortableContext>
  </section>;
}
