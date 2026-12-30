"use client";

import { useEffect, useRef, useState } from "react";
import type { RoadmapItem } from "@/lib/roadmap/schema";
import type { ItemCredit } from "@/lib/rules";
import type { TermKey, TermStatus } from "@/lib/roadmap/terms";
import { canToggleCompleted, termLabel } from "@/lib/roadmap/view";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const kindLabel: Record<RoadmapItem["kind"], string> = { course: "교과", otherCourse: "기타 과목", extracurricular: "비교과", academic: "학사제도", external: "교외활동" };
const categoryLabel: Record<string, string> = { 전기: "전공기초", 전필: "전공필수", 전선: "전공선택" };

export default function ItemCard({ item, status, credit, needsCheck, shared, rulesMissing, targetTerms, onComplete, onMove, onRemove, onMemo, onCountsFor }: {
  item: RoadmapItem; status: TermStatus | null; credit?: ItemCredit; needsCheck?: boolean; shared?: boolean; rulesMissing: boolean; targetTerms: TermKey[];
  onComplete: (completed: boolean) => void; onMove: (term: TermKey) => void; onRemove: () => void; onMemo: (memo: string | undefined) => void;
  onCountsFor: (value: "track1" | "track2") => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [memo, setMemo] = useState(item.memo ?? "");
  const cardRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const toggleable = canToggleCompleted(item, status);
  const category = credit?.track1Category ?? credit?.track2Category;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: `item:${item.id}`, data: { kind: "item", itemId: item.id, term: item.term }, attributes: { roleDescription: "끌어서 옮길 수 있는 항목" } });
  const itemName = item.kind === "course" ? item.courseName : item.name;

  useEffect(() => {
    if (!menuOpen) return;
    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !cardRef.current?.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [menuOpen]);

  function closeMenu(restoreFocus = false) {
    setMenuOpen(false);
    setMoveOpen(false);
    if (restoreFocus) menuButtonRef.current?.focus();
  }

  return <article ref={(node) => { cardRef.current = node; setNodeRef(node); }} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.45 : undefined }} onKeyDown={(event) => { if (event.key === "Escape" && menuOpen) { event.preventDefault(); event.stopPropagation(); closeMenu(true); } }} onBlur={(event) => {
    // Safari는 마우스 클릭 때 relatedTarget을 null로 줄 수 있어, 이 경우 blur만으로 메뉴를 닫지 않아요.
    if (menuOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) closeMenu();
  }} className={`grid min-w-0 gap-1.5 rounded-md border bg-white px-2 py-2 hover:border-hsu-300 ${item.completed ? "border-line" : "border-line border-l-[3px] border-l-hsu-300"}`}>
    <div className="flex min-w-0 items-start gap-1.5">
      <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} aria-label={`${itemName} 끌어서 옮기기`} className="-ml-2 flex size-6 shrink-0 touch-none items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-700" title="끌어서 옮기기">
        <svg aria-hidden="true" viewBox="0 0 12 18" className="size-3" fill="currentColor"><circle cx="3" cy="3" r="1.5"/><circle cx="9" cy="3" r="1.5"/><circle cx="3" cy="9" r="1.5"/><circle cx="9" cy="9" r="1.5"/><circle cx="3" cy="15" r="1.5"/><circle cx="9" cy="15" r="1.5"/></svg>
      </button>
      <label className="-m-1 flex size-6 shrink-0 cursor-pointer items-center justify-center">
        <input type="checkbox" aria-label={`${item.kind === "course" ? item.courseName : item.name} 완료`} checked={item.completed} disabled={!toggleable} onChange={(event) => onComplete(event.target.checked)} className="size-5 accent-hsu-800 disabled:opacity-60" />
      </label>
      <div className="min-w-0 flex-1">
        <p {...listeners} className={`break-words select-none [-webkit-touch-callout:none] cursor-grab text-sm font-bold leading-6 ${item.completed ? "text-ink-muted" : "text-ink"}`}>{itemName}</p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
          <span className="font-bold text-brand">{kindLabel[item.kind]}{item.kind === "course" && category && <span title={categoryLabel[category]}> · {category}</span>}</span>
          {(item.kind === "course" || item.kind === "otherCourse") && <span>{credit?.credits ?? item.credits}학점</span>}
        </p>
      </div>
      <div className="relative shrink-0">
        <button ref={menuButtonRef} type="button" aria-haspopup="true" aria-expanded={menuOpen} aria-label={`${item.kind === "course" ? item.courseName : item.name} 메뉴`} onClick={() => { if (menuOpen) closeMenu(); else setMenuOpen(true); }} className="flex size-7 items-center justify-center rounded-sm text-ink-muted hover:bg-slate-100 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700"><span className="sr-only">메뉴</span><svg aria-hidden="true" viewBox="0 0 16 4" className="w-4" fill="currentColor"><circle cx="2" cy="2" r="1.6"/><circle cx="8" cy="2" r="1.6"/><circle cx="14" cy="2" r="1.6"/></svg></button>
        {menuOpen && <div role="menu" className="absolute right-0 top-8 z-10 grid min-w-32 gap-1 rounded-lg border bg-white p-2 shadow-lg">
          {!moveOpen && <>
            <button type="button" role="menuitem" onClick={() => setMoveOpen(true)} className="rounded px-2 py-1 text-left text-sm hover:bg-slate-50">옮기기</button>
            {!rulesMissing && shared && item.kind === "course" && <div role="group" aria-label="전공 학점을 셀 트랙" className="grid min-w-44 gap-1 border-y border-slate-100 py-2">
              <p className="px-2 text-xs font-semibold">전공 학점을 셀 트랙</p>
              {(["track1", "track2"] as const).map((value) => <button key={value} type="button" role="menuitemradio" aria-checked={(item.countsFor ?? "track1") === value} onClick={() => { onCountsFor(value); closeMenu(true); }} className="rounded px-2 py-1 text-left text-sm hover:bg-slate-50 aria-checked:bg-emerald-50 aria-checked:font-semibold aria-checked:text-emerald-900">{value === "track1" ? "1트랙" : "2트랙"}{(item.countsFor ?? "track1") === value ? " (선택됨)" : ""}</button>)}
            </div>}
            {(item.kind === "external" || item.kind === "otherCourse") && <button type="button" role="menuitem" onClick={() => { if (!memoOpen) { setMemo(item.memo ?? ""); setMemoOpen(true); } closeMenu(); }} className="rounded px-2 py-1 text-left text-sm hover:bg-slate-50">메모</button>}
            <button type="button" role="menuitem" onClick={() => { closeMenu(); onRemove(); }} className="rounded px-2 py-1 text-left text-sm text-red-700 hover:bg-red-50">빼기</button>
          </>}
          {moveOpen && <><p className="px-2 text-xs font-semibold">학기 고르기</p>{targetTerms.map((term) => <button key={term} type="button" role="menuitem" disabled={term === item.term} onClick={() => { onMove(term); closeMenu(); }} className="rounded px-2 py-1 text-left text-xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-500">{termLabel(term)}{term === item.term ? " (지금 여기)" : ""}</button>)}</>}
        </div>}
      </div>
    </div>
    {!rulesMissing && needsCheck && <p title="지금 고른 트랙 교육과정에 없는 과목이에요" className="ml-[2.9rem] text-xs text-amber-800">확인 필요</p>}
    {!rulesMissing && shared && item.kind === "course" && <p title="두 트랙 사이 중복 인정 규정 데이터가 아직 없어 한 트랙에만 셌어요" className="ml-[2.9rem] w-fit rounded-sm bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">두 트랙 공통 · {item.countsFor === "track2" ? "2트랙" : "1트랙"}에 셈</p>}
    {credit?.duplicateOf && <p className="ml-[2.9rem] text-xs text-amber-800">같은 과목이 이미 있어요</p>}
    {item.memo && !memoOpen && <p className="break-words text-xs text-slate-600">메모: {item.memo}</p>}
    {memoOpen && <div className="grid gap-2">
      <label className="grid gap-1 text-xs">메모 (200자 이하)<textarea value={memo} maxLength={200} onChange={(event) => setMemo(event.target.value)} className="w-full rounded border p-2 text-sm" /></label>
      <div className="flex gap-2"><button type="button" onClick={() => { onMemo(memo.trim() || undefined); setMemoOpen(false); }} className="rounded bg-hsu-800 px-3 py-2 text-sm text-white">저장</button><button type="button" onClick={() => setMemoOpen(false)} className="rounded border px-3 py-2 text-sm">취소</button></div>
    </div>}
  </article>;
}
