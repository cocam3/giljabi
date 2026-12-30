"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { SetTermGoalResult } from "@/lib/roadmap/ops";
import type { TermKey } from "@/lib/roadmap/terms";
import { TERM_GOAL_MAX } from "@/lib/roadmap/schema";
import { termLabel } from "@/lib/roadmap/view";

type ErrorReason = Extract<SetTermGoalResult, { ok: false }>["reason"];

const errorText: Record<ErrorReason, string> = {
  tooLong: "60자 이하로 적어 주세요",
  lineBreak: "한 줄로 적어 주세요",
  control: "쓸 수 없는 글자가 있어요",
};

export default function TermGoalInput({ term, value, onSave }: {
  term: TermKey;
  value: string;
  onSave: (term: TermKey, text: string) => Promise<ErrorReason | null>;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<ErrorReason | null>(null);
  const submitting = useRef(false);
  // Esc 로 되돌린 직후의 blur 는 저장하지 않는다 (그 blur 는 아직 고치던 글을 들고 있다).
  const skipBlur = useRef(false);

  async function submit() {
    if (draft === value || submitting.current) return;
    submitting.current = true;
    setError(null);
    try {
      const reason = await onSave(term, draft);
      setError(reason);
      if (reason === null) setDraft(value);
    } finally {
      submitting.current = false;
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void submit();
      event.currentTarget.blur();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setDraft(value);
      setError(null);
      skipBlur.current = true;
      event.currentTarget.blur();
    }
  }

  const length = [...draft].length;
  return (
    <div className="mb-2 min-w-0">
      <div className="flex min-w-0 items-center gap-2">
        <input
          type="text"
          aria-label={`${termLabel(term)} 목표 (나만 보여요)`}
          placeholder="이번 학기 목표 (나만 보여요)"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          onBlur={() => {
            if (skipBlur.current) {
              skipBlur.current = false;
              return;
            }
            void submit();
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 rounded border border-dashed border-slate-300 bg-transparent px-2 py-1 text-xs placeholder:text-slate-500 focus-visible:border-solid focus-visible:border-hsu-800 focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-hsu-800"
        />
        {length > 50 && <span className="shrink-0 text-xs text-slate-600">{length}/{TERM_GOAL_MAX}</span>}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{errorText[error]}</p>}
    </div>
  );
}
