"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Track } from "@/lib/data/schemas";
import { createRoadmap, newRoadmapInputForTrack, validateNewRoadmapInput } from "@/lib/roadmap";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";

export default function CreateRoadmapButton({ track, tracks }: { track: Track; tracks: Track[] }) {
  const router = useRouter();
  const repository = useRoadmapRepository();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);
  const errorId = useId();
  const input = newRoadmapInputForTrack(track);
  const validation = validateNewRoadmapInput(input, tracks);

  async function makeRoadmap() {
    if (!repository || !validation.ok || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const roadmap = createRoadmap(input);
      await repository.saveRoadmap(roadmap);
      router.push(`/plan/${roadmap.id}`);
    } catch {
      // 어떤 이유로 실패해도 학생에게 알리고 다시 누를 수 있게 한다.
      setFailed(true);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void makeRoadmap()}
        disabled={!repository || !validation.ok || saving}
        aria-busy={saving}
        aria-describedby={failed ? errorId : undefined}
        className="min-h-11 w-full rounded-xl bg-emerald-800 px-4 py-3 font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {saving ? "만드는 중…" : "이 트랙으로 로드맵 만들기"}
      </button>
      {failed && <p id={errorId} role="alert" className="mt-3 text-sm text-red-800">로드맵을 만들지 못했어요. 다시 눌러 주세요.</p>}
    </div>
  );
}
