"use client";

import { useEffect, useRef, useState } from "react";
import type { Course, MicroDegree, Track } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap/schema";
import type { TermKey } from "@/lib/roadmap/terms";
import { termLabel, visibleTermsWithItems } from "@/lib/roadmap/view";
import CourseTab from "./CourseTab";
import type { CoursePanelRow } from "@/lib/roadmap/panel";
import ExtracurricularTab from "./ExtracurricularTab";
import AcademicTab from "./AcademicTab";
import ExternalTab from "./ExternalTab";

const tabs = ["교과", "비교과", "학사제도", "교외활동"] as const;
type Tab = (typeof tabs)[number];

export default function AddPanel({ roadmap, courses, tracks, microDegrees, targetTerm, onTargetTerm, rulesMissing, open, saveError, message, duplicateMessage, onClose, onUndo, onAddCourse, onAddOther, onAddExtracurricular, onAddAcademic, onAddExternal }: {
  roadmap: Roadmap; courses: Course[]; tracks: Track[]; microDegrees: MicroDegree[]; targetTerm: TermKey; onTargetTerm: (term: TermKey) => void;
  rulesMissing: boolean; open: boolean; saveError: string; message: string | null; duplicateMessage: string | null;
  onClose: () => void; onUndo: () => void; onAddCourse: (row: CoursePanelRow) => boolean | Promise<boolean>; onAddOther: (input: { name: string; credits: number }) => boolean | Promise<boolean>;
  onAddExtracurricular: (input: { name: string }) => Promise<boolean>; onAddAcademic: (input: { name: string; mdId?: string }) => Promise<boolean>; onAddExternal: (input: { category: "어학시험" | "자격증" | "인턴" | "대외활동" | "기타"; name: string; memo?: string }) => Promise<boolean>;
}) {
  const [tab, setTab] = useState<Tab>("교과");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const terms = visibleTermsWithItems(roadmap.showSeasonal, roadmap);
  useEffect(() => { if (open) titleRef.current?.focus(); }, [open]);
  function onTabKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const next = (tabs.indexOf(tab) + offset + tabs.length) % tabs.length;
    setTab(tabs[next]);
    tabRefs.current[next]?.focus();
  }
  return <>
    {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" aria-hidden="true" onClick={onClose} />}
    <aside aria-label="항목 추가" hidden={!open}
      className={`${open ? "" : "hidden"} fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white px-4 pb-4 shadow-2xl lg:sticky lg:inset-x-auto lg:top-4 lg:bottom-auto lg:max-h-[calc(100dvh-2rem)] lg:w-80 lg:shrink-0 lg:self-start lg:rounded-xl lg:shadow-sm`}>
      <div className="sticky top-0 z-20 -mx-4 bg-white px-4 pt-4 pb-3 rounded-t-2xl lg:rounded-t-xl">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 ref={titleRef} tabIndex={-1} className="text-lg font-bold">항목 추가</h2><button type="button" onClick={onClose} className="rounded border px-3 py-1.5 text-sm focus-visible:outline-2">닫기</button></div>
        <label className="grid gap-1 text-sm font-medium">넣을 학기<select value={targetTerm} onChange={(event) => onTargetTerm(event.target.value as TermKey)} className="min-w-0 rounded border border-slate-300 px-3 py-2">{terms.map((term) => <option key={term} value={term}>{termLabel(term)}</option>)}</select></label>
        {message && <div role="status" className="mt-2 flex items-center justify-between gap-2 rounded bg-emerald-50 p-2 text-sm text-emerald-950"><span className="min-w-0">{message}</span><button type="button" onClick={onUndo} className="shrink-0 font-semibold underline">되돌리기</button></div>}
        {saveError && <p role="alert" className="mt-2 text-sm text-red-700">{saveError}</p>}
        {duplicateMessage && <p role="alert" className="mt-2 text-sm text-amber-900">{duplicateMessage}</p>}
      </div>
      <div role="tablist" aria-label="항목 종류" onKeyDown={onTabKey} className="mt-4 grid grid-cols-4 border-b border-slate-200">
        {tabs.map((item, index) => <button key={item} ref={(node) => { tabRefs.current[index] = node; }} id={`add-tab-${index}`} type="button" role="tab" aria-selected={tab === item} aria-controls="add-tabpanel" tabIndex={tab === item ? 0 : -1} onClick={() => setTab(item)} className={`min-w-0 px-1 py-2 text-xs ${tab === item ? "border-b-2 border-emerald-800 font-bold text-emerald-900" : "text-slate-600"}`}>{item}</button>)}
      </div>
      <div id="add-tabpanel" role="tabpanel" aria-labelledby={`add-tab-${tabs.indexOf(tab)}`} className="mt-4 min-w-0">
        {tab === "교과" ? <CourseTab courses={courses} tracks={tracks} roadmap={roadmap} targetTerm={targetTerm} rulesMissing={rulesMissing} onAddCourse={onAddCourse} onAddOther={onAddOther} /> : tab === "비교과" ? <ExtracurricularTab onAdd={onAddExtracurricular} /> : tab === "학사제도" ? <AcademicTab microDegrees={microDegrees} roadmap={roadmap} rulesMissing={rulesMissing} onAddMicroDegree={(input) => onAddAcademic(input)} onAddOther={(input) => onAddAcademic(input)} /> : <ExternalTab onAdd={onAddExternal} />}
      </div>
    </aside>
  </>;
}
