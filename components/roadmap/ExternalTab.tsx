"use client";

import { useState } from "react";
import { EXTERNAL_CATEGORIES, validateExternalInput } from "@/lib/roadmap/panel";

export default function ExternalTab({ onAdd }: { onAdd: (input: { category: "어학시험" | "자격증" | "인턴" | "대외활동" | "기타"; name: string; memo?: string }) => Promise<boolean> }) {
  const [category, setCategory] = useState(""); const [name, setName] = useState(""); const [memo, setMemo] = useState("");
  const [errors, setErrors] = useState<{ category?: string; name?: string; memo?: string }>({});
  return <form className="grid min-w-0 gap-3" onSubmit={async (event) => { event.preventDefault(); const result = validateExternalInput({ category, name, memo }); if (!result.ok) { setErrors(result.errors); return; } setErrors({}); if (await onAdd(result.value)) { setCategory(""); setName(""); setMemo(""); } }}>
    <label className="grid gap-1 text-sm">종류<select value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-0 rounded border border-slate-300 px-3 py-2"><option value="">종류를 골라 주세요</option>{EXTERNAL_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}</select>{errors.category && <span role="alert" className="text-xs text-red-700">{errors.category}</span>}</label>
    <label className="grid gap-1 text-sm">이름<input value={name} onChange={(event) => setName(event.target.value)} maxLength={101} className="min-w-0 rounded border border-slate-300 px-3 py-2" />{errors.name && <span role="alert" className="text-xs text-red-700">{errors.name}</span>}</label>
    <label className="grid gap-1 text-sm">메모<textarea value={memo} onChange={(event) => setMemo(event.target.value)} maxLength={201} rows={3} className="min-w-0 resize-y rounded border border-slate-300 px-3 py-2" />{errors.memo && <span role="alert" className="text-xs text-red-700">{errors.memo}</span>}</label>
    <button type="submit" className="justify-self-start rounded bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">넣기</button>
  </form>;
}
