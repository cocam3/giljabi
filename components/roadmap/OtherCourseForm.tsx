"use client";

import { useState } from "react";
import { validateOtherCourseInput } from "@/lib/roadmap/panel";

export default function OtherCourseForm({ onAdd }: { onAdd: (input: { name: string; credits: number }) => boolean | Promise<boolean> }) {
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState("");
  const [credits, setCredits] = useState("");
  const [errors, setErrors] = useState<{ name?: string; credits?: string }>({});
  return <section className="grid gap-2 border-t border-slate-200 pt-4">
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="justify-self-start text-sm font-semibold text-emerald-900 underline">목록에 없는 과목 추가</button>
    {expanded && <form className="grid gap-3" onSubmit={async (event) => { event.preventDefault(); const result = validateOtherCourseInput({ name, credits }); if (!result.ok) { setErrors(result.errors); return; } setErrors({}); if (await onAdd(result.value)) { setName(""); setCredits(""); } }}>
      <p className="text-xs text-slate-600">목록에 없는 과목은 총 학점에만 더해요. 전공 학점에는 들어가지 않아요.</p>
      <label className="grid gap-1 text-sm">과목 이름<input value={name} onChange={(event) => setName(event.target.value)} maxLength={101} className="min-w-0 rounded border border-slate-300 px-3 py-2" />{errors.name && <span role="alert" className="text-xs text-red-700">{errors.name}</span>}</label>
      <label className="grid gap-1 text-sm">학점<input inputMode="decimal" value={credits} onChange={(event) => setCredits(event.target.value)} className="min-w-0 rounded border border-slate-300 px-3 py-2" />{errors.credits && <span role="alert" className="text-xs text-red-700">{errors.credits}</span>}</label>
      <button type="submit" className="justify-self-start rounded bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">넣기</button>
    </form>}
  </section>;
}
