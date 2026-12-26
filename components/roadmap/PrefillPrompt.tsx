"use client";

export default function PrefillPrompt({ available, hasTrack2 = false, onFill, onStartEmpty }: { available: boolean; hasTrack2?: boolean; onFill: () => void; onStartEmpty: () => void }) {
  if (!available) return <p className="rounded-lg bg-slate-50 p-4 text-sm">{hasTrack2 ? "1·2트랙" : "1트랙"} 교육과정 데이터가 아직 없어요</p>;
  return <section className="grid gap-3 rounded-md border border-hsu-200 bg-hsu-50 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
    <p className="text-sm font-medium">{hasTrack2 ? "1·2트랙 권장 과목을 학기 칸에 미리 채울까요?" : "내 1트랙 권장 과목을 학기 칸에 미리 채울까요?"}</p>
    <button type="button" onClick={onFill} className="rounded-md bg-hsu-800 px-3 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700">채우기</button>
    <button type="button" onClick={onStartEmpty} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700">빈 칸으로 시작</button>
  </section>;
}
