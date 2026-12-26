"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAccountStatus } from "@/components/account/useAccountStatus";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import { isDemoRoadmapId, readDemoProfile } from "@/components/roadmap/demoRoadmap";
import {
  currentTermKey,
  RoadmapStorageError,
  saveStatusLabel,
  setCompleted,
  termChecklist,
  termChoices,
  termLabel,
  termProgressText,
  type Profile,
  type Roadmap,
  type RoadmapRepository,
  type SaveState,
  type TermKey,
} from "@/lib/roadmap";
import ChecklistSection from "./ChecklistSection";

const actionClass = "inline-flex min-h-11 items-center text-sm font-medium text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

type LoadResult =
  | { kind: "noProfile" }
  | { kind: "noRoadmap" }
  | { kind: "error"; message: string }
  | { kind: "ready"; profile: Profile; roadmap: Roadmap };

async function loadPrimary(repository: RoadmapRepository): Promise<LoadResult> {
  try {
    const id = await repository.getPrimaryRoadmapId();
    const demoProfile = id && isDemoRoadmapId(id) ? readDemoProfile() : null;
    const profile = demoProfile ?? await repository.getProfile();
    if (!profile) return { kind: "noProfile" };
    const roadmap = id ? await repository.getRoadmap(id) : null;
    if (!roadmap) return { kind: "noRoadmap" };
    return { kind: "ready", profile, roadmap };
  } catch (cause) {
    const message = cause instanceof RoadmapStorageError ? cause.message : "불러오지 못했어요";
    return { kind: "error", message };
  }
}

interface SaveQueue {
  latest: Roadmap;
  tail: Promise<void>;
}

export default function TermStatus() {
  const repository = useRoadmapRepository();
  const { status } = useAccountStatus();
  const savePlace = status === "loggedIn" ? "account" : "device";
  const [loaded, setLoaded] = useState<{ source: RoadmapRepository; result: LoadResult } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<TermKey | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState("");
  const queue = useRef<SaveQueue | null>(null);

  useEffect(() => {
    if (!repository) return;
    let active = true;
    void loadPrimary(repository).then((result) => {
      if (!active) return;
      if (result.kind === "ready") {
        queue.current = { latest: result.roadmap, tail: Promise.resolve() };
      }
      setSelected(null);
      setSaveState("saved");
      setSaveError("");
      setLoaded({ source: repository, result });
    });
    return () => {
      active = false;
      queue.current = null;
    };
  }, [repository, attempt]);

  if (!loaded || loaded.source !== repository) {
    return <p className="mt-8">불러오는 중…</p>;
  }

  const { result } = loaded;
  if (result.kind === "noProfile") {
    return (
      <div className="mt-8">
        <p>입학년도와 지금 학기를 알려 주면 이번 학기를 보여 줘요</p>
        <Link href="/me" className={actionClass}>
          기본 정보 입력
        </Link>
      </div>
    );
  }
  if (result.kind === "noRoadmap") {
    return (
      <div className="mt-8">
        <p>아직 로드맵이 없어요</p>
        <Link href="/plan" className={actionClass}>
          로드맵 만들기
        </Link>
      </div>
    );
  }
  if (result.kind === "error") {
    return (
      <div className="mt-8">
        <p role="alert" className="text-red-800">
          {result.message}
        </p>
        <button
          type="button"
          className={actionClass}
          onClick={() => {
            setLoaded(null);
            setAttempt((value) => value + 1);
          }}
        >
          다시 시도
        </button>
      </div>
    );
  }

  const { roadmap, profile } = result;
  const source = loaded.source;
  const current = currentTermKey(profile);
  const choices = termChoices(roadmap, profile);
  const checklist = termChecklist(roadmap, selected ?? current, profile);
  const { groups, total, done, credits } = checklist;
  const editUrl = `/plan/${encodeURIComponent(roadmap.id)}`;

  function toggle(id: string, checked: boolean) {
    const pending = queue.current;
    if (!pending) return;
    const previous = pending.latest;
    const next = setCompleted(previous, id, checked);
    pending.latest = next;
    setLoaded({ source, result: { kind: "ready", profile, roadmap: next } });
    setSaveState("saving");
    setSaveError("");

    pending.tail = pending.tail.then(async () => {
      if (queue.current !== pending) return;
      try {
        await source.saveRoadmap(next);
        if (queue.current === pending && pending.latest === next) {
          setSaveState("saved");
        }
      } catch (cause) {
        if (queue.current !== pending) return;
        // 실패한 변경을 포함한 뒤 요청들은 이전 대기열에 남겨 실행을 건너뛴다.
        queue.current = { latest: previous, tail: Promise.resolve() };
        setLoaded({ source, result: { kind: "ready", profile, roadmap: previous } });
        setSaveState("failed");
        setSaveError(cause instanceof Error ? cause.message : "");
      }
    });
  }

  return (
    <div className="mt-8 wrap-anywhere">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-xl font-semibold text-emerald-950">
          {roadmap.name}
        </p>
        <p role="status" className="shrink-0 pt-1 text-sm text-slate-600">
          {saveStatusLabel(saveState, savePlace)}
        </p>
      </div>
      <Link href={editUrl} className={actionClass}>
        로드맵에서 고치기
      </Link>
      {saveState === "failed" && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-red-800">
          저장하지 못했어요. {saveError}
        </p>
      )}
      <label className="mt-3 flex items-center gap-3 font-medium">
        학기
        <select
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-400 bg-white px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          value={checklist.term}
          onChange={(event) => setSelected(choices[event.target.selectedIndex])}
        >
          {choices.map((term) => (
            <option key={term} value={term}>
              {termLabel(term)}{term === current ? " (이번 학기)" : ""}
            </option>
          ))}
        </select>
      </label>
      {total === 0 ? (
        <div className="mt-6 rounded-xl bg-slate-50 p-5 text-center">
          <p>이 학기 계획이 없어요</p>
          <Link href={editUrl} className={actionClass}>
            로드맵에서 고치기
          </Link>
        </div>
      ) : (
        <div className="mt-6 rounded-xl bg-emerald-50 p-5 text-emerald-950">
          <p className="text-lg font-semibold">
            {termProgressText(done, total)}
          </p>
          <div
            role="progressbar"
            aria-label={`${checklist.label} 완료 항목`}
            aria-valuenow={done}
            aria-valuemax={total}
            className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-100"
          >
            <div className="h-full bg-emerald-700" style={{ width: `${done / total * 100}%` }} />
          </div>
          {groups.some((group) => group.key === "course") && (
            <p className="mt-3 text-sm">
              교과 {credits.planned}학점 계획 · {credits.completed}학점 완료
            </p>
          )}
        </div>
      )}
      {groups.map((group) => (
        <ChecklistSection key={group.key} group={group} status={checklist.status} onToggle={toggle} />
      ))}
    </div>
  );
}
