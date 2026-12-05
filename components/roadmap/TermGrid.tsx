"use client";

import type { Profile, Roadmap, RoadmapItem } from "@/lib/roadmap/schema";
import type { CreditSummary } from "@/lib/rules";
import type { TermKey } from "@/lib/roadmap/terms";
import { visibleTerms, visibleTermsWithItems } from "@/lib/roadmap/view";
import TermCell from "./TermCell";

export default function TermGrid({ roadmap, profile, credits, rulesMissing, onComplete, onMove, onRemove, onMemo, onAdd, panelOpen }: {
  roadmap: Roadmap; profile: Profile | null; credits: CreditSummary;
  rulesMissing: boolean;
  onComplete: (itemId: string, completed: boolean) => void; onMove: (itemId: string, term: TermKey) => void;
  onRemove: (item: RoadmapItem) => void; onMemo: (itemId: string, memo: string | undefined) => void;
  onAdd: (term: TermKey, trigger: HTMLButtonElement) => void; panelOpen: boolean;
}) {
  const terms = visibleTermsWithItems(roadmap.showSeasonal, roadmap);
  const moveTargets = visibleTerms(roadmap.showSeasonal);
  return <div className={`grid min-w-0 gap-3 ${panelOpen ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-4"}`}>
    {terms.map((term) => <div key={term} className="min-w-0">
      <TermCell term={term} roadmap={roadmap} profile={profile} credits={credits} targetTerms={moveTargets} rulesMissing={rulesMissing}
        onComplete={onComplete} onMove={onMove} onRemove={onRemove} onMemo={onMemo} onAdd={onAdd} />
    </div>)}
  </div>;
}
