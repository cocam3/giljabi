"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Course, MicroDegree, Requirement, RuleData, Track } from "@/lib/data/schemas";
import { addItem, moveItem, removeItem, setCompleted, setCountsFor, setTermGoal, updateFiveYearPlan, updateItemMemo, updateRoadmapInfo, type FiveYearEntry, type Profile, type Roadmap, type RoadmapItem, type RoadmapItemInput } from "@/lib/roadmap";
import type { TermKey } from "@/lib/roadmap/terms";
import { progressView } from "@/lib/roadmap";
import { findPrefillText, prefillCreditNote, prefillRecommendedCourses } from "@/lib/roadmap/prefill";
import { saveStatusLabel, type SavePlace, type SaveState } from "@/lib/roadmap";
import { addItemAt, courseRowToItemInput, type CoursePanelRow, type NewItemDragData } from "@/lib/roadmap/panel";
import { judgeGraduation, summarizeCredits } from "@/lib/rules";
import { termLabel, visibleTermsWithItems } from "@/lib/roadmap/view";
import ProgressBars from "./ProgressBars";
import TermGrid from "./TermGrid";
import PrefillPrompt from "./PrefillPrompt";
import { useDemoRoadmapRepository } from "./useDemoRoadmapRepository";
import LocalDemoDataBanner from "./LocalDemoDataBanner";
import { isDemoRoadmapId } from "./demoRoadmap";
import { useAccountStatus } from "@/components/account/useAccountStatus";
import AddPanel from "./AddPanel";
import FiveYearPlanTab from "./FiveYearPlanTab";
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin, useSensor, useSensors, type Active, type CollisionDetection, type Over } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { dropTarget, newItemDropTarget, type DropOver } from "@/lib/roadmap/view";

export default function RoadmapEditor({ roadmapId, courses, tracks, microDegrees, requirements, rulesMissing, filledFromFind = false }: {
  roadmapId: string;
  courses: Course[];
  tracks: Track[];
  microDegrees: MicroDegree[];
  requirements: Requirement[];
  rulesMissing: boolean;
  filledFromFind?: boolean;
}) {
  const repository = useDemoRoadmapRepository(roadmapId);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const pendingSaves = useRef<{ revision: number; confirmed: Roadmap } | null>(null);
  // 로그인해서 계정 저장소를 쓰는 동안에만 "계정에 저장됨" 으로 보인다 (SCREENS 7장).
  const { status: accountStatus } = useAccountStatus();
  const savePlace: SavePlace = accountStatus === "loggedIn" && !isDemoRoadmapId(roadmapId) ? "account" : "device";
  const [loadMessages, setLoadMessages] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<{ roadmap: Roadmap; message: string } | null>(null);
  const [prefillDismissed, setPrefillDismissed] = useState(false);
  const [filled, setFilled] = useState<{ before: Roadmap; after: Roadmap; message: string } | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [targetTerm, setTargetTerm] = useState<TermKey>("1-1");
  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);
  const [draggedItem, setDraggedItem] = useState<RoadmapItem | null>(null);
  const [draggedNewItemName, setDraggedNewItemName] = useState<string | null>(null);
  const [moveMessage, setMoveMessage] = useState("");
  const [view, setView] = useState<"terms" | "fiveYear">("terms");
  const panelTrigger = useRef<HTMLElement | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const collisionDetection: CollisionDetection = (args) => {
    const pointerHits = pointerWithin(args);
    const termHit = pointerHits.find((hit) => args.droppableContainers.find((container) => container.id === hit.id)?.data.current?.kind === "term");
    if (termHit) {
      const term = args.droppableContainers.find((container) => container.id === termHit.id)?.data.current?.term;
      const cardHits = pointerHits.filter((hit) => {
        const data = args.droppableContainers.find((container) => container.id === hit.id)?.data.current;
        return data?.kind === "item" && data.term === term;
      });
      return cardHits.length ? closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((container) => cardHits.some((hit) => hit.id === container.id)) }) : [termHit];
    }
    if (args.pointerCoordinates) return [];
    return closestCenter(args);
  };

  const refresh = useCallback(async () => {
    if (!repository) return;
    const [found, savedProfile] = await Promise.all([repository.getRoadmap(roadmapId), repository.getProfile()]);
    setRoadmap(found);
    setSaveState("saved");
    setProfile(savedProfile);
    if (savedProfile) setTargetTerm(`${savedProfile.currentYear}-${savedProfile.currentSemester}` as TermKey);
    const report = repository.getLoadReport();
    setLoadMessages([report.recovered ? "저장된 로드맵 일부를 읽지 못했어요." : "", report.storageUnavailable ? "이 브라우저에서는 저장되지 않아요." : ""].filter(Boolean));
    setLoaded(true);
  }, [repository, roadmapId]);

  useEffect(() => {
    queueMicrotask(() => { void refresh(); });
    return () => { pendingSaves.current = null; };
  }, [refresh]);
  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    if (!panelOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); closePanel(); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panelOpen]);

  const admissionYear = profile?.admissionYear ?? null;
  const evaluation = useMemo(() => {
    if (!roadmap) return null;
    if (rulesMissing) return { credits: summarizeCredits(roadmap, courses) };
    const rules: RuleData = {
      courses,
      tracks,
      requirements,
      micro_degrees: microDegrees,
      competencies: [], // 졸업 판정에는 역량 데이터를 쓰지 않는다.
    };
    const result = judgeGraduation({ roadmap, admissionYear, rules });
    return {
      credits: result.credits,
      progress: progressView(result, admissionYear),
      ratios: result.progress.graduationCredits,
      items: result.progress.roadmapItems,
      requiredTotal: result.requirements.filter((row) => row.type === "총학점").reduce<number | null>((max, row) => max === null || row.required > max ? row.required : max, null),
    };
  }, [roadmap, admissionYear, rulesMissing, courses, tracks, requirements, microDegrees]);
  const credits = evaluation?.credits;

  async function save(next: Roadmap, previous = roadmap, clearUndo = true): Promise<boolean> {
    if (!repository || !previous) return false;
    // 저장소는 같은 로드맵을 요청 순서대로 쓴다. 마지막 응답만 완료·실패를 표시한다.
    const batch = pendingSaves.current ??= { revision: 0, confirmed: previous };
    const revision = ++batch.revision;
    const isLatest = () => pendingSaves.current === batch && batch.revision === revision;
    if (clearUndo) setUndo(null);
    if (!visibleTermsWithItems(next.showSeasonal, next).includes(targetTerm)) {
      setTargetTerm(profile ? `${profile.currentYear}-${profile.currentSemester}` as TermKey : "1-1");
    }
    setRoadmap(next);
    setSaveState("saving");
    setError("");
    try {
      await repository.saveRoadmap(next);
      batch.confirmed = next;
      if (!isLatest()) return true;
      pendingSaves.current = null;
      setSaveState("saved");
      return true;
    } catch (cause) {
      if (!isLatest()) return false;
      pendingSaves.current = null;
      setRoadmap(batch.confirmed);
      setUndo(null);
      setSaveState("failed");
      setError(cause instanceof Error ? cause.message : "저장하지 못했어요.");
      return false;
    }
  }

  function openPanel(term: TermKey | undefined, trigger: HTMLElement) {
    panelTrigger.current = trigger;
    if (term) setTargetTerm(term);
    setDuplicateMessage(null);
    setPanelOpen(true);
  }

  function closePanel() {
    setPanelOpen(false);
    setDuplicateMessage(null);
    requestAnimationFrame(() => panelTrigger.current?.focus());
  }

  async function addToTerm(input: Parameters<typeof addItem>[1], displayName: string): Promise<boolean> {
    if (!roadmap || !repository) return false;
    const result = addItem(roadmap, { ...input, term: targetTerm });
    if (!result.ok) {
      setDuplicateMessage(`이미 ${termLabel(result.existingTerm)}에 있어요`);
      setUndo(null);
      return false;
    }
    setDuplicateMessage(null);
    const saved = await save(result.roadmap, roadmap, false);
    if (saved) setUndo({ roadmap, message: `${displayName} 항목을 ${termLabel(targetTerm)}에 넣었어요` });
    return saved;
  }

  async function setGoal(term: TermKey, text: string): Promise<"tooLong" | "lineBreak" | "control" | null> {
    if (!roadmap) return null;
    const result = setTermGoal(roadmap, term, text);
    if (!result.ok) return result.reason;
    if (result.roadmap === roadmap) return null;
    await save(result.roadmap);
    return null;
  }

  async function remove(item: RoadmapItem) {
    if (!roadmap) return;
    const old = roadmap;
    const saved = await save(removeItem(roadmap, item.id), old, false);
    if (saved) setUndo({ roadmap: old, message: `${item.kind === "course" ? item.courseName : item.name} 항목을 뺐어요` });
  }

  async function changeCountsFor(itemId: string, value: "track1" | "track2") {
    if (!roadmap || rulesMissing) return;
    const result = setCountsFor(roadmap, itemId, value, courses, { now: new Date() });
    if (!result.ok) { setError("두 트랙에 모두 있는 과목만 바꿀 수 있어요."); return; }
    if (result.roadmap !== roadmap) await save(result.roadmap);
  }

  async function restore() {
    if (undo) await save(undo.roadmap);
  }

  function addCourse(row: CoursePanelRow): Promise<boolean> {
    return addToTerm(courseRowToItemInput(row, targetTerm, crypto.randomUUID()), row.courseName);
  }

  function addOtherCourse(input: { name: string; credits: number }): Promise<boolean> {
    return addToTerm({ id: crypto.randomUUID(), term: targetTerm, completed: false, kind: "otherCourse", ...input }, input.name);
  }

  function addExtracurricular(input: { name: string }): Promise<boolean> {
    const item: RoadmapItemInput = { id: crypto.randomUUID(), term: targetTerm, completed: false, kind: "extracurricular", name: input.name };
    return addToTerm(item, input.name);
  }

  function addAcademic(input: { name: string; mdId?: string }): Promise<boolean> {
    const item: RoadmapItemInput = { id: crypto.randomUUID(), term: targetTerm, completed: false, kind: "academic", ...input };
    return addToTerm(item, input.name);
  }

  function addExternal(input: { category: "어학시험" | "자격증" | "인턴" | "대외활동" | "기타"; name: string; memo?: string }): Promise<boolean> {
    const item: RoadmapItemInput = { id: crypto.randomUUID(), term: targetTerm, completed: false, kind: "external", ...input };
    return addToTerm(item, input.name);
  }

  function itemName(item: RoadmapItem) { return item.kind === "course" ? item.courseName : item.name; }
  function overValue(over: Over | null): DropOver | null {
    const data = over?.data.current;
    if (data?.kind === "item" && typeof data.itemId === "string") return { kind: "item", itemId: data.itemId };
    if (data?.kind === "term" && typeof data.term === "string") return { kind: "term", term: data.term as TermKey };
    return null;
  }
  function finishDrag(active: Active, over: Over | null) {
    const data = active.data.current;
    if (data?.kind === "item" && typeof data.itemId === "string" && roadmap) {
      const target = dropTarget(roadmap, data.itemId, overValue(over));
      const item = roadmap.items.find((entry) => entry.id === data.itemId);
      if (!target || !item) {
        setMoveMessage("");
        return;
      }
      void save(moveItem(roadmap, data.itemId, target.toTerm, target.toIndex)).then(
        (saved) => setMoveMessage(saved ? `${itemName(item)} 항목을 ${termLabel(target.toTerm)}로 옮겼어요` : `${itemName(item)} 항목을 옮기지 못했어요`),
        () => setMoveMessage(`${itemName(item)} 항목을 옮기지 못했어요`),
      );
      return;
    }
    if (data?.kind === "new" && roadmap) {
      const target = newItemDropTarget(roadmap, overValue(over));
      if (!target) return;
      const dragData = data as NewItemDragData;
      const id = crypto.randomUUID();
      const input: RoadmapItemInput = dragData.source === "course"
        ? courseRowToItemInput(dragData.row, target.toTerm, id)
        : { id, term: target.toTerm, completed: false, kind: "academic", name: dragData.name, mdId: dragData.mdId };
      const result = addItemAt(roadmap, input, target.toIndex);
      if (!result.ok) {
        setDuplicateMessage(`이미 ${termLabel(result.existingTerm)}에 있어요`);
        setUndo(null);
        return;
      }
      setDuplicateMessage(null);
      void save(result.roadmap, roadmap, false).then((saved) => {
        if (saved) {
          const message = `${dragData.displayName} 항목을 ${termLabel(target.toTerm)}에 넣었어요`;
          setUndo({ roadmap, message });
          setMoveMessage(message);
        } else setMoveMessage(`${dragData.displayName} 항목을 넣지 못했어요`);
      });
    }
  }

  async function fillCourses() {
    if (!roadmap || !repository) return;
    const result = prefillRecommendedCourses(updateRoadmapInfo(roadmap, {}), courses, () => crypto.randomUUID());
    const saved = await save(result.roadmap, roadmap);
    if (!saved) return;
    setFilled({ before: roadmap, after: result.roadmap, message: result.message });
  }

  async function undoFill() {
    if (!filled || roadmap !== filled.after) return;
    if (!await save(filled.before)) return;
    setFilled(null);
    setMoveMessage("채우기를 되돌렸어요");
  }

  function changeView(nextView: "terms" | "fiveYear") {
    setView(nextView);
    if (nextView === "fiveYear") {
      setPanelOpen(false);
      setDuplicateMessage(null);
      setUndo(null);
      setMoveMessage("");
    }
  }

  function handleViewKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextView = event.key === "ArrowRight"
      ? (view === "terms" ? "fiveYear" : "terms")
      : (view === "terms" ? "fiveYear" : "terms");
    changeView(nextView);
    document.getElementById(`view-tab-${nextView}`)?.focus();
  }

  function saveFiveYearEntry(index: number, entry: FiveYearEntry): Promise<boolean> {
    if (!roadmap) return Promise.resolve(false);
    return save(updateFiveYearPlan(roadmap, index, entry));
  }

  if (!loaded) return <p className="py-10 text-sm text-slate-600">로드맵을 불러오는 중…</p>;
  if (!roadmap) return <section className="rounded-md border border-slate-200 p-6"><p className="font-semibold">로드맵을 찾을 수 없어요</p><Link href="/plan" className="mt-3 inline-block text-hsu-800 underline">내 로드맵 목록으로</Link></section>;

  const track1 = tracks.find((track) => track.track_id === roadmap.track1Id);
  const track2 = roadmap.track2Id ? tracks.find((track) => track.track_id === roadmap.track2Id) : null;
  const hasTrackCourses = courses.some((course) => course.track_id === roadmap.track1Id || course.track_id === roadmap.track2Id);
  const fillText = filled ? filled.message : filledFromFind ? findPrefillText(roadmap.items) : null;
  // P-16: 권장 과목을 전부 넣으므로 지금 학점과 필요한 학점을 같이 보여 준다. 과목을 빼면 숫자도 바뀐다.
  const fillNote = fillText && credits && roadmap.items.length > 0
    ? `${fillText} ${prefillCreditNote(credits.total.withPlanned, evaluation?.requiredTotal ?? null)}` : null;
  // 채운 뒤 다른 것을 고쳤으면 그 변경까지 지워지므로 되돌리기를 숨긴다.
  const canUndoFill = filled !== null && roadmap === filled.after;
  return <div className="grid min-w-0 gap-5">
    <LocalDemoDataBanner roadmapId={roadmapId} />
    {rulesMissing && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">아직 학교 데이터가 없어요</p>}
    {loadMessages.map((message) => <p key={message} className="text-sm text-amber-800">{message}</p>)}
    {profile === null && <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">입학년도와 지금 학기를 입력하면 지난 학기 완료 체크를 할 수 있어요 <Link href={`/me?next=${encodeURIComponent(`/plan/${roadmapId}`)}`} className="font-semibold text-hsu-800 underline">기본 정보 입력</Link></p>}
    <header className="grid min-w-0 gap-3 rounded-md border border-line border-t-2 border-t-brand bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-extrabold text-ink">{roadmap.name}</h1>
        <dl className="mt-2 flex min-w-0 flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
          <div className="flex min-w-0 gap-1.5"><dt className="shrink-0 font-bold text-brand">1트랙</dt><dd className="min-w-0 break-words">{track1 ? <Link href={`/tracks/${track1.track_id}`} className="rounded underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">{track1.name}</Link> : `${roadmap.track1Id} · 트랙 데이터 없음`}</dd></div>
          <div className="flex min-w-0 gap-1.5"><dt className="shrink-0 font-bold text-brand">2트랙</dt><dd className="min-w-0 break-words">{roadmap.track2Id && track2 ? <Link href={`/tracks/${track2.track_id}`} className="rounded underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">{track2.name}</Link> : roadmap.track2Id ? `${roadmap.track2Id} · 트랙 데이터 없음` : "아직 미정"}</dd></div>
          {roadmap.career && <div className="flex min-w-0 gap-1.5"><dt className="shrink-0 font-bold text-brand">희망 진로</dt><dd className="min-w-0 break-words">{roadmap.career}</dd></div>}
        </dl>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={roadmap.showSeasonal} onChange={(event) => { const showSeasonal = event.target.checked; void save(updateRoadmapInfo(roadmap, { showSeasonal })); }} className="size-4 accent-hsu-800" />계절학기 칸 보이기</label>
          <p role="status">{saveStatusLabel(saveState, savePlace)}</p>
        </div>
      </div>
      <Link href={`/plan/${roadmap.id}/check`} className="inline-flex min-h-12 items-center justify-center rounded-md bg-hsu-800 px-6 text-base font-bold text-white hover:bg-hsu-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700">졸업요건 판정 보기 →</Link>
    </header>
    {fillNote && <div className="grid gap-1 rounded-md bg-hsu-50 p-3 text-sm text-hsu-950 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-3">
      <p role="status">{fillNote}</p>
      {canUndoFill && <button type="button" onClick={() => void undoFill()} className="min-h-8 w-fit rounded-md border border-hsu-700 bg-white px-3 text-sm font-semibold text-hsu-800 sm:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">채우기 되돌리기</button>}
    </div>}
    {error && !panelOpen && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {evaluation && (
      <ProgressBars
        total={evaluation.credits.total}
        progress={evaluation.progress}
        ratios={"ratios" in evaluation ? evaluation.ratios : null}
        items={"items" in evaluation ? evaluation.items : null}
        checkHref={`/plan/${roadmap.id}/check`}
      />
    )}
    <div role="tablist" aria-label="로드맵 보기" className="flex gap-0 border-b-2 border-brand">
      <button id="view-tab-terms" type="button" role="tab" aria-selected={view === "terms"} aria-controls="view-panel-terms" tabIndex={view === "terms" ? 0 : -1} onClick={() => changeView("terms")} onKeyDown={handleViewKeyDown} className={`min-h-12 rounded-t-md px-6 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-800 ${view === "terms" ? "bg-brand text-white" : "bg-page text-ink-muted hover:text-brand"}`}>학기 로드맵</button>
      <button id="view-tab-fiveYear" type="button" role="tab" aria-selected={view === "fiveYear"} aria-controls="view-panel-fiveYear" tabIndex={view === "fiveYear" ? 0 : -1} onClick={() => changeView("fiveYear")} onKeyDown={handleViewKeyDown} className={`min-h-12 rounded-t-md px-6 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-800 ${view === "fiveYear" ? "bg-brand text-white" : "bg-page text-ink-muted hover:text-brand"}`}>졸업 후 5년 계획</button>
    </div>
    {view === "terms" && <div id="view-panel-terms" role="tabpanel" aria-labelledby="view-tab-terms" className="grid min-w-0 gap-5">
    {roadmap.items.length === 0 && !prefillDismissed && <PrefillPrompt available={hasTrackCourses} hasTrack2={roadmap.track2Id !== null} onFill={() => void fillCourses()} onStartEmpty={() => setPrefillDismissed(true)} />}
    <p role="status" className="sr-only">{moveMessage}</p>
    <DndContext id="roadmap-dnd" sensors={sensors} collisionDetection={collisionDetection} onDragStart={({ active }) => { setMoveMessage(""); const data = active.data.current; const id = data?.itemId; setDraggedItem(data?.kind === "item" ? roadmap.items.find((item) => item.id === id) ?? null : null); setDraggedNewItemName(data?.kind === "new" && typeof data.displayName === "string" ? data.displayName : null); }} onDragCancel={() => { setMoveMessage(""); setDraggedItem(null); setDraggedNewItemName(null); }} onDragEnd={({ active, over }) => { finishDrag(active, over); setDraggedItem(null); setDraggedNewItemName(null); }} accessibility={{
      announcements: {
        onDragStart: ({ active }) => { if (active.data.current?.kind !== "item") return undefined; const id = active.data.current.itemId; const item = roadmap.items.find((entry) => entry.id === id); return item ? `${itemName(item)} 항목을 잡았어요` : undefined; },
        onDragOver: ({ active, over }) => { if (active.data.current?.kind !== "item") return undefined; const target = overValue(over); if (target?.kind === "item" && target.itemId === active.data.current?.itemId) return undefined; const term = target?.kind === "term" ? target.term : target?.kind === "item" ? roadmap.items.find((item) => item.id === target.itemId)?.term : undefined; return term ? `${termLabel(term)} 위에 있어요` : undefined; },
        onDragEnd: ({ active, over }) => { if (active.data.current?.kind !== "item") return undefined; const id = active.data.current.itemId; const item = roadmap.items.find((entry) => entry.id === id); const target = dropTarget(roadmap, String(id ?? ""), overValue(over)); return item && !target ? `${itemName(item)} 항목을 제자리에 놓았어요` : undefined; },
        onDragCancel: ({ active }) => active.data.current?.kind === "item" ? "옮기기를 취소했어요" : undefined,
      }, screenReaderInstructions: { draggable: "스페이스를 눌러 잡고 화살표로 옮긴 뒤 스페이스로 놓아요. Esc 를 누르면 취소해요." },
    }}>
    <div className="flex min-w-0 items-start gap-4">
    <div className="min-w-0 flex-1">
    <div className="mb-3 flex justify-end"><button type="button" onClick={(event) => openPanel(undefined, event.currentTarget)} className="min-h-11 rounded-md bg-brand px-4 text-sm font-bold text-white hover:bg-hsu-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">＋ 항목 추가</button></div>
    {credits && <TermGrid roadmap={roadmap} profile={profile} credits={credits} panelOpen={panelOpen}
      // 계정 저장(supabase)은 T-038 2부에서 붙인다. 그 전에 로그인 상태에서 적으면 서버에 안 남아 사라지므로 숨긴다.
      goalEditable={accountStatus !== "loggedIn" || isDemoRoadmapId(roadmapId)} onGoal={setGoal}
      onComplete={(itemId, completed) => { const item = roadmap.items.find((entry) => entry.id === itemId); if (item) void save(setCompleted(roadmap, itemId, completed)); }}
      rulesMissing={rulesMissing}
      onMove={(itemId, term: TermKey) => void save(moveItem(roadmap, itemId, term, Number.MAX_SAFE_INTEGER))}
      onRemove={remove} onMemo={(itemId, memo) => void save(updateItemMemo(roadmap, itemId, memo))}
      onCountsFor={(itemId, value) => void changeCountsFor(itemId, value)}
      onAdd={(term, trigger) => openPanel(term, trigger)} />}
    </div>
    <AddPanel roadmap={roadmap} courses={courses} tracks={tracks} microDegrees={microDegrees} targetTerm={targetTerm} onTargetTerm={(term) => { setTargetTerm(term); setDuplicateMessage(null); }} rulesMissing={rulesMissing} open={panelOpen} saveError={error} message={undo?.message ?? null} duplicateMessage={duplicateMessage} onClose={closePanel} onUndo={() => void restore()} onAddCourse={addCourse} onAddOther={addOtherCourse} onAddExtracurricular={addExtracurricular} onAddAcademic={addAcademic} onAddExternal={addExternal} />
    </div>
    <DragOverlay>{(draggedItem || draggedNewItemName) && <div className="max-w-xs rounded-md border border-hsu-700 bg-white px-4 py-3 text-sm font-medium shadow-lg">{draggedItem ? itemName(draggedItem) : draggedNewItemName}</div>}</DragOverlay>
    </DndContext>
    {undo && !panelOpen && <div role="status" className="fixed inset-x-3 bottom-4 z-20 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-md bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"><span className="min-w-0 truncate">{undo.message}</span><button type="button" onClick={() => void restore()} className="shrink-0 rounded border border-white/50 px-3 py-1 focus-visible:outline-2 focus-visible:outline-offset-2">되돌리기</button></div>}
    </div>}
    {/* 탭을 오가도 적던 글이 남도록 5년 계획은 떼지 않고 숨기기만 한다 */}
    <div id="view-panel-fiveYear" role="tabpanel" aria-labelledby="view-tab-fiveYear" hidden={view !== "fiveYear"} className={view === "fiveYear" ? "grid min-w-0 gap-5" : "hidden"}><FiveYearPlanTab plan={roadmap.fiveYearPlan} onSave={saveFiveYearEntry} /></div>
  </div>;
}
