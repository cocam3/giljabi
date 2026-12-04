"use client";

import { useState } from "react";
import type { MicroDegree } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap/schema";
import { microDegreeGroups, validateNameInput } from "@/lib/roadmap/panel";
import { termLabel } from "@/lib/roadmap/view";
import NewItemHandle from "./NewItemHandle";

export default function AcademicTab({ microDegrees, roadmap, rulesMissing, onAddMicroDegree, onAddOther }: { microDegrees: MicroDegree[]; roadmap: Roadmap; rulesMissing: boolean; onAddMicroDegree: (input: { name: string; mdId: string }) => Promise<boolean>; onAddOther: (input: { name: string }) => Promise<boolean> }) {
  const groups = microDegreeGroups(microDegrees);
  const [name, setName] = useState(""); const [error, setError] = useState("");
  return <div className="grid min-w-0 gap-5">
    <section className="grid min-w-0 gap-3"><h3 className="font-semibold">마이크로디그리</h3>
      {rulesMissing ? <p className="text-sm text-slate-600">아직 학교 데이터가 없어요</p> : groups.length === 0 ? <p className="text-sm text-slate-600">마이크로디그리 데이터가 아직 없어요</p> : groups.map((group) => {
        const existing = roadmap.items.find((item) => item.kind === "academic" && item.mdId === group.mdId);
        return <article key={group.mdId} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 p-3">
          <div className="flex min-w-0 items-start gap-2"><NewItemHandle id={`new:md:${group.mdId}`} data={{ kind: "new", source: "microDegree", name: group.name, mdId: group.mdId, displayName: group.name }} label={`${group.name} 끌어서 넣기`} /><p className="min-w-0 break-words text-sm font-semibold">{group.name}</p></div><p className="break-words text-xs text-slate-600">{group.type}{group.needsApplication && " · 신청이 필요해요"}</p>
          {group.inconsistent && <p className="text-xs text-amber-900">데이터 확인 필요</p>}
          <ul className="grid min-w-0 gap-1 text-sm">{group.courses.map((course, index) => <li key={`${index}-${course.courseName}`} className="break-words">{course.courseName} · {course.credits}학점</li>)}</ul>
          <p className="break-all text-xs text-slate-600">{/^https?:\/\//.test(group.source) ? <a href={group.source} target="_blank" rel="noopener noreferrer" aria-label={`${group.name} 출처 (새 창)`} className="underline">출처</a> : group.source} · 기준일 {group.asOf}</p>
          <div className="flex min-w-0 flex-wrap items-center gap-2"><button type="button" aria-label={`${group.name} 넣기`} onClick={() => void onAddMicroDegree({ name: group.name, mdId: group.mdId })} className="rounded border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900">넣기</button>{existing?.kind === "academic" && <span className="break-words text-xs text-slate-600">{termLabel(existing.term)}에 있어요</span>}</div>
        </article>;
      })}
    </section>
    <section className="grid min-w-0 gap-2 border-t border-slate-200 pt-4"><h3 className="font-semibold">그 밖의 제도 직접 입력</h3>
      <form className="grid gap-3" onSubmit={async (event) => { event.preventDefault(); const result = validateNameInput({ name }); if (!result.ok) { setError(result.errors.name ?? ""); return; } setError(""); if (await onAddOther(result.value)) setName(""); }}>
        <label className="grid gap-1 text-sm">이름<input value={name} onChange={(event) => setName(event.target.value)} placeholder="교환학생" maxLength={101} className="min-w-0 rounded border border-slate-300 px-3 py-2" />{error && <span role="alert" className="text-xs text-red-700">{error}</span>}</label>
        <button type="submit" className="justify-self-start rounded bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">넣기</button>
      </form>
    </section>
  </div>;
}
