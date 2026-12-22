"use client";

import { useState } from "react";
import type { NonCreditRequirement } from "@/lib/roadmap/checkView";

export default function NonCreditCard({ row, title, checked, onChange }: {
  row: NonCreditRequirement;
  title: string;
  checked: boolean;
  onChange: (ruleId: string, checked: boolean) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function change(value: boolean) {
    setSaving(true);
    setError(false);
    try {
      await onChange(row.rule_id, value);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="min-w-0 break-words rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-2">{row.value}</p>
      <label className="inline-flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          disabled={saving}
          onChange={(event) => void change(event.target.checked)}
          className="size-5 focus-visible:outline-2 focus-visible:outline-emerald-700"
        />
        달성했어요
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          저장하지 못했어요. 다시 눌러 주세요.
        </p>
      )}
      <p className="mt-3 break-words text-xs text-slate-600">
        <a
          className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-emerald-700"
          href={row.source}
          target="_blank"
          rel="noreferrer"
        >
          출처
        </a>
        {" · 기준일 "}{row.as_of}{row.note ? ` · ${row.note}` : ""}
      </p>
    </li>
  );
}
