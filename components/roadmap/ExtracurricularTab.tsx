"use client";

import { useState } from "react";
import { validateNameInput } from "@/lib/roadmap/panel";

export default function ExtracurricularTab({ onAdd }: { onAdd: (input: { name: string }) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return <form className="grid min-w-0 gap-3" onSubmit={async (event) => { event.preventDefault(); const result = validateNameInput({ name }); if (!result.ok) { setError(result.errors.name ?? ""); return; } setError(""); if (await onAdd(result.value)) setName(""); }}>
    <p className="break-words text-sm text-slate-600">비교과 프로그램 목록 데이터가 아직 없어 이름을 직접 적어요. 비교과 포인트는 계산하지 않아요.</p>
    <label className="grid gap-1 text-sm">이름<input value={name} onChange={(event) => setName(event.target.value)} maxLength={101} className="min-w-0 rounded border border-slate-300 px-3 py-2" />{error && <span role="alert" className="text-xs text-red-700">{error}</span>}</label>
    <button type="submit" className="justify-self-start rounded bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">넣기</button>
  </form>;
}
