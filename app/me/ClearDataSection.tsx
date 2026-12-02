"use client";

import { useState } from "react";
import type { LocalRoadmapRepository } from "@/lib/roadmap";

export default function ClearDataSection({ repository, onCleared }: { repository: LocalRoadmapRepository; onCleared: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [roadmapCount, setRoadmapCount] = useState(0);
  const [message, setMessage] = useState("");

  async function openConfirmation() {
    const roadmaps = await repository.listRoadmaps();
    setRoadmapCount(roadmaps.length);
    setMessage("");
    setConfirming(true);
  }

  async function clearData() {
    await repository.clearAll();
    setConfirming(false);
    setMessage("이 기기의 정보를 모두 지웠어요");
    onCleared();
  }

  return (
    <section aria-label="저장 정보 지우기" className="border-t border-slate-200 pt-6">
      <button type="button" onClick={openConfirmation} className="min-h-12 rounded-lg border border-red-300 bg-white px-4 text-sm font-medium text-red-800 hover:bg-red-50">이 기기에 저장된 내 정보 모두 지우기</button>
      {confirming && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm leading-relaxed text-red-950">기본 정보와 로드맵 {roadmapCount}개, 비학점 체크가 모두 지워져요. 되돌릴 수 없어요.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => void clearData()} className="min-h-12 rounded-lg bg-red-700 px-4 font-semibold text-white hover:bg-red-800">모두 지우기</button>
          <button type="button" onClick={() => setConfirming(false)} className="min-h-12 rounded-lg border border-slate-300 bg-white px-4 font-medium">취소</button>
        </div>
      </div>}
      {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
    </section>
  );
}
