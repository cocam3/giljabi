"use client";

import { useState } from "react";
import { useLocalRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";

export default function ClearDataSection({ onCleared }: { onCleared: () => void }) {
  // 계정 저장소를 전달받지 않고, 항상 이 기기의 저장소만 연다.
  const repository = useLocalRoadmapRepository();
  const [confirming, setConfirming] = useState(false);
  const [roadmapCount, setRoadmapCount] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function openConfirmation() {
    if (!repository || busy) return;
    setBusy(true); setError(""); setMessage("");
    try { setRoadmapCount((await repository.listRoadmaps()).length); setConfirming(true); }
    catch { setError("이 기기의 로드맵을 읽지 못했어요."); }
    finally { setBusy(false); }
  }

  async function clearData() {
    if (!repository || busy) return;
    setBusy(true); setError("");
    try {
      await repository.clearAll();
      setConfirming(false); setMessage("이 기기의 정보를 모두 지웠어요"); onCleared();
    } catch { setError("이 기기의 정보를 지우지 못했어요."); }
    finally { setBusy(false); }
  }

  const buttonClass = "min-h-12 rounded-lg border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:opacity-50";
  return <section aria-label="저장 정보 지우기" className="border-t border-slate-200 pt-6">
    <button type="button" disabled={!repository || busy} onClick={() => void openConfirmation()} className={`${buttonClass} border-red-300 bg-white text-red-800 hover:bg-red-50`}>이 기기에 저장된 내 정보 모두 지우기</button>
    {confirming && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
      <p className="text-sm leading-relaxed text-red-950">이 기기의 기본 정보와 로드맵 {roadmapCount}개, 5년 계획, 비학점 체크가 모두 지워져요. 계정 데이터는 그대로 있어요. 되돌릴 수 없어요.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => void clearData()} className={`${buttonClass} bg-red-700 text-white hover:bg-red-800`}>모두 지우기</button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={`${buttonClass} border-slate-300 bg-white`}>취소</button>
      </div>
    </div>}
    {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>;
}
