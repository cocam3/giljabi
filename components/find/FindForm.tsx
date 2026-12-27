"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { findRequestSchema, findResponseSchema, type FindResponse } from "@/lib/ai/find/schemas";
import { findErrorMessage, postingLength, type FindResultContext } from "@/lib/ai/find/view";
import FindResult from "./FindResult";
import type { Course, Track } from "@/lib/data/schemas";

const tabs = ["직무로 찾기", "채용공고로 찾기"];
const fieldClass = "mt-2 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:bg-slate-100";

export default function FindForm({ courses, tracks }: { courses: Course[]; tracks: Track[] }) {
  const [tab, setTab] = useState(0);
  const [jobTitle, setJobTitle] = useState("");
  const [jobPosting, setJobPosting] = useState("");
  const [interests, setInterests] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ response: FindResponse; context: FindResultContext } | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const resultRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const postingRef = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  const count = postingLength(jobPosting);

  useEffect(() => { if (result) resultRef.current?.focus(); }, [result]);

  function switchTab(event: KeyboardEvent<HTMLButtonElement>) {
    let next: number;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = 1 - tab;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 1;
    else return;
    event.preventDefault();
    setTab(next);
    setError("");
    tabRefs.current[next]?.focus();
  }

  function editAgain() {
    setResult(null);
    requestAnimationFrame(() => (tab === 0 ? titleRef.current : postingRef.current)?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const body = tab === 0 ? {
      jobTitle, interests: interests.split(",").map((value) => value.trim()).filter(Boolean),
    } : { jobPosting };
    const validation = findRequestSchema.safeParse(body);
    if (!validation.success) { setError(validation.error.issues[0].message); return; }
    const context: FindResultContext = {
      tab: tab === 0 ? "job" : "posting",
      jobTitle: tab === 0 ? validation.data.jobTitle ?? "" : "",
    };
    submitting.current = true;
    setPending(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/find", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), cache: "no-store",
      });
      let data: unknown;
      try { data = await response.json(); }
      catch (failure) {
        if (!(failure instanceof SyntaxError)) throw failure;
        setError(findErrorMessage(response.status));
        return;
      }
      if (!response.ok) { setError(findErrorMessage(response.status, data)); return; }
      const parsed = findResponseSchema.safeParse(data);
      if (!parsed.success) { setError(findErrorMessage(response.status)); return; }
      setResult({ response: parsed.data, context });
    } catch {
      setError(findErrorMessage());
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-10">
      <section aria-label="직무·공고 입력" className={`${result ? "hidden sm:block" : ""} rounded-2xl border border-slate-200 bg-white p-5 sm:p-8`}>
        <div role="tablist" aria-label="트랙 찾는 방법" className="flex gap-2 border-b border-slate-200">
          {tabs.map((label, index) => (
            <button key={label} type="button" role="tab" id={`find-tab-${index}`} aria-selected={tab === index}
              aria-controls={`find-panel-${index}`} tabIndex={tab === index ? 0 : -1} disabled={pending}
              ref={(node) => { tabRefs.current[index] = node; }} onKeyDown={switchTab}
              onClick={() => { setTab(index); setError(""); }}
              className={`min-h-12 flex-1 border-b-2 px-1 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-emerald-700 sm:flex-none sm:px-6 sm:text-base ${tab === index ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500"}`}>
              {label}
            </button>
          ))}
        </div>
        <p id="find-privacy" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-950">이름·학번·연락처는 넣지 마세요. 개인정보로 보이는 부분은 가리고 분석해요. 입력한 공고는 저장하지 않아요. 로드맵을 만들면 직무는 희망 진로로 저장해요.</p>
        <form onSubmit={submit} aria-busy={pending} className="mt-6">
          <fieldset disabled={pending}>
            <legend className="sr-only">추천에 필요한 내용</legend>
            <div role="tabpanel" id="find-panel-0" aria-labelledby="find-tab-0" hidden={tab !== 0}>
              <label htmlFor="find-title" className="font-semibold">희망 직무</label>
              <input ref={titleRef} id="find-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)}
                required={tab === 0} autoComplete="off" aria-describedby="find-privacy find-career-help" className={fieldClass} />
              <label htmlFor="find-interests" className="mt-5 block font-semibold">관심 분야 <span className="text-sm font-normal text-slate-500">(선택)</span></label>
              <input id="find-interests" value={interests} onChange={(event) => setInterests(event.target.value)}
                autoComplete="off" aria-describedby="find-interests-help" className={fieldClass} />
              <p id="find-interests-help" className="mt-2 text-sm text-slate-500">쉼표로 나누어 최대 5개, 분야마다 20자까지 적어 주세요.</p>
            </div>
            <div role="tabpanel" id="find-panel-1" aria-labelledby="find-tab-1" hidden={tab !== 1}>
              <label htmlFor="find-posting" className="font-semibold">채용공고 붙여 넣기</label>
              <textarea ref={postingRef} id="find-posting" value={jobPosting} onChange={(event) => setJobPosting(event.target.value)}
                required={tab === 1} rows={8} autoComplete="off" aria-describedby="find-privacy find-count find-limit" className={`${fieldClass} resize-y`} />
              <p id="find-count" className="mt-2 text-right text-sm text-slate-500">{count.label}</p>
              <p id="find-limit" role="status" className="mt-2 text-sm text-amber-800">{count.overLimit ? "앞부분 5,000자만 분석해요" : ""}</p>
            </div>
            <p id="find-career-help" className="mt-5 text-sm leading-relaxed text-slate-500">고용24 진로적성검사에서 나온 직무가 있으면 직무 탭에 적어 보세요.</p>
            <button type="submit" disabled={pending} className="mt-6 min-h-12 w-full rounded-xl bg-emerald-800 px-6 py-3 font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-60 sm:w-auto">
              {pending ? "분석하는 중…" : "추천 받기"}
            </button>
          </fieldset>
          {pending && <p role="status" className="mt-4 text-sm text-slate-600">분석하는 중…</p>}
          {error && <p role="alert" className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        </form>
      </section>
      {result && <div ref={resultRef} tabIndex={-1} aria-label="추천 결과" className="rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">
        <FindResult result={result.response} context={result.context} onEdit={editAgain} courses={courses} tracks={tracks} />
      </div>}
    </div>
  );
}
