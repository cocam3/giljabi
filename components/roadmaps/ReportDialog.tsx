"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { reportReasonSchema, type ReportReason } from "@/lib/db/publicRoadmaps";
import { buttonClass } from "./styles";

const reasons: { value: ReportReason; label: string }[] = [
  { value: "privacy", label: "개인정보가 보여요" }, { value: "abuse", label: "욕설·불쾌한 내용이에요" },
  { value: "spam", label: "광고·장난이에요" }, { value: "other", label: "기타" },
];

export default function ReportDialog({ roadmapId, trigger, onClose, onReported }: {
  roadmapId: string; trigger: RefObject<HTMLButtonElement | null>; onClose: () => void; onReported: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const firstReason = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const request = useRef<AbortController | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const currentDialog = dialog.current;
    const currentTrigger = trigger.current;
    currentDialog?.showModal();
    firstReason.current?.focus();
    return () => {
      request.current?.abort();
      currentDialog?.close();
      currentTrigger?.focus();
    };
  }, [trigger]);

  async function send() {
    if (submitting.current) return;
    const parsed = reportReasonSchema.safeParse(reason);
    if (!parsed.success) { setError("신고 이유를 골라 주세요."); return; }
    submitting.current = true;
    setPending(true); setError("");
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(`/api/roadmaps/${encodeURIComponent(roadmapId)}/report`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: parsed.data }), cache: "no-store", signal: controller.signal,
      });
      if (response.status !== 204) throw new Error("신고를 보내지 못했어요. 다시 시도해 주세요.");
      if (!controller.signal.aborted) { onReported(); onClose(); }
    } catch {
      if (!controller.signal.aborted) setError("신고를 보내지 못했어요. 다시 시도해 주세요.");
    } finally {
      if (!controller.signal.aborted) { submitting.current = false; setPending(false); }
    }
  }

  return <dialog ref={dialog} aria-labelledby="report-title" aria-describedby="report-description" onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-black/40">
    <h2 id="report-title" className="text-lg font-bold">신고</h2>
    <p id="report-description" className="mt-2 text-sm text-slate-600">이유를 골라 주세요. 관리자가 확인할게요.</p>
    <form className="mt-4 grid gap-4" aria-busy={pending} onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <fieldset disabled={pending} className="grid gap-1"><legend className="mb-2 text-sm font-semibold">신고 이유</legend>
        {reasons.map((item, index) => <label key={item.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 text-sm focus-within:outline-2 focus-within:outline-emerald-700">
          <input ref={index === 0 ? firstReason : undefined} type="radio" name="report-reason" value={item.value} checked={reason === item.value} onChange={() => setReason(item.value)} className="size-4 accent-emerald-800" />{item.label}
        </label>)}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <p role="status" className="text-sm text-slate-600">{pending ? "신고를 보내는 중…" : ""}</p>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={pending} className={`${buttonClass} bg-emerald-800 text-white`}>보내기</button><button type="button" onClick={onClose} className={buttonClass}>닫기</button></div>
    </form>
  </dialog>;
}
