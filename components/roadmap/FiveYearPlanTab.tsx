"use client";

import { useState } from "react";
import type { FiveYearEntry, FiveYearPlan } from "@/lib/roadmap";
import { FIVE_YEAR_CHIPS, FIVE_YEAR_TEXT_MAX, toggleChip, validateFiveYearText } from "@/lib/roadmap/panel";

export default function FiveYearPlanTab({ plan, onSave }: { plan: FiveYearPlan; onSave: (yearIndex: number, entry: FiveYearEntry) => Promise<boolean> }) {
  const [draft, setDraft] = useState(() => plan.map((entry) => entry.text));

  return <section className="grid min-w-0 gap-4" aria-label="졸업 후 5년 계획">
    <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">이 계획은 나만 볼 수 있어요. 로드맵을 공개해도 보이지 않아요.</p>
    {plan.map((entry, index) => {
      const yearLabel = `졸업 후 ${index + 1}년`;
      const textId = `five-year-text-${index + 1}`;
      const descriptionId = `five-year-description-${index + 1}`;
      const validation = validateFiveYearText(draft[index]);
      const description = validation.ok
        ? <p id={descriptionId} className="text-sm text-slate-600">남은 글자 {FIVE_YEAR_TEXT_MAX - validation.value.length}자</p>
        : <p id={descriptionId} role="alert" className="text-sm text-red-700">{validation.errors.text}</p>;

      return <article key={index} className="grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">{yearLabel}</h2>
        <div role="group" aria-label={`${yearLabel} 종류`} className="flex min-w-0 flex-wrap gap-2">
          {FIVE_YEAR_CHIPS.map((chip) => {
            const pressed = entry.chips.includes(chip);
            return <button
              key={chip}
              type="button"
              aria-pressed={pressed}
              onClick={() => { void onSave(index, { chips: toggleChip(entry.chips, chip), text: entry.text }); }}
              className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${pressed ? "border-emerald-800 bg-emerald-50 text-emerald-950" : "border-slate-300 bg-white text-slate-800"}`}
            >{chip}</button>;
          })}
        </div>
        <label htmlFor={textId} className="text-sm font-medium text-slate-800">{yearLabel} 계획</label>
        <textarea
          id={textId}
          value={draft[index]}
          aria-describedby={descriptionId}
          onChange={(event) => setDraft((current) => current.map((text, currentIndex) => currentIndex === index ? event.target.value : text))}
          onBlur={() => {
            const result = validateFiveYearText(draft[index]);
            if (result.ok && result.value !== entry.text) void onSave(index, { chips: entry.chips, text: result.value });
          }}
          className="min-h-28 w-full min-w-0 resize-y rounded-lg border border-slate-300 p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
        />
        {description}
      </article>;
    })}
  </section>;
}
