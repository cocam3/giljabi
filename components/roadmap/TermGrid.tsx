"use client";

import type { Profile, Roadmap, RoadmapItem } from "@/lib/roadmap/schema";
import type { CreditSummary } from "@/lib/rules";
import type { TermKey } from "@/lib/roadmap/terms";
import { visibleTerms, visibleTermsWithItems } from "@/lib/roadmap/view";
import TermCell from "./TermCell";

export default function TermGrid({ roadmap, profile, credits, rulesMissing, goalEditable, onGoal, onComplete, onMove, onRemove, onMemo, onCountsFor, onAdd, panelOpen }: {
  roadmap: Roadmap; profile: Profile | null; credits: CreditSummary;
  goalEditable: boolean; onGoal: (term: TermKey, text: string) => Promise<"tooLong" | "lineBreak" | "control" | null>;
  rulesMissing: boolean;
  onComplete: (itemId: string, completed: boolean) => void; onMove: (itemId: string, term: TermKey) => void;
  onRemove: (item: RoadmapItem) => void; onMemo: (itemId: string, memo: string | undefined) => void;
  onCountsFor: (itemId: string, value: "track1" | "track2") => void;
  onAdd: (term: TermKey, trigger: HTMLButtonElement) => void; panelOpen: boolean;
}) {
  const terms = visibleTermsWithItems(roadmap.showSeasonal, roadmap);
  const moveTargets = visibleTerms(roadmap.showSeasonal);
  return <div className={`grid min-w-0 gap-3 ${panelOpen ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-4"}`}>
    {terms.map((term) => <div key={term} className="min-w-0">
      <TermCell term={term} roadmap={roadmap} profile={profile} credits={credits} targetTerms={moveTargets} rulesMissing={rulesMissing}
        goal={roadmap.termGoals[term] ?? ""} goalEditable={goalEditable} onGoal={onGoal}
        onComplete={onComplete} onMove={onMove} onRemove={onRemove} onMemo={onMemo} onCountsFor={onCountsFor} onAdd={onAdd} />
    </div>)}
  </div>;
}
