import type { FindResponse } from "@/lib/ai/find/schemas";
import type { FindResultContext } from "@/lib/ai/find/view";
import TrackRecommendation from "./TrackRecommendation";

export default function FindResult({ result, context, onEdit }: { result: FindResponse; context: FindResultContext; onEdit: () => void }) {
  return (
    <section aria-labelledby="find-result-heading" className="min-w-0 space-y-6">
      {result.notices.length > 0 && <ul aria-label="추천 안내" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        {result.notices.map((notice, index) => <li key={index} className="whitespace-pre-wrap break-words">{notice}</li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="find-result-heading" className="text-2xl font-bold">추천 트랙 <span className="text-emerald-700">{result.recommendations.length}개</span></h2>
        <button type="button" onClick={onEdit} className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">다시 입력하기</button>
      </div>
      {result.extracted.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="font-semibold">공고에서 찾은 역량</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {result.extracted.map((item, index) => <li key={index} className="max-w-full rounded-xl bg-slate-100 px-3 py-2 text-sm">
            <details className="break-words">
              <summary className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-emerald-700">{item.label}<span className="ml-2 text-xs text-slate-500">인용 보기</span></summary>
              <blockquote className="mt-2 whitespace-pre-wrap text-slate-600">“{item.quote}”</blockquote>
            </details>
          </li>)}
        </ul>
      </div>}
      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2">
        {result.recommendations.map((recommendation) => <TrackRecommendation key={recommendation.track_id} recommendation={recommendation} context={context} />)}
      </div>
    </section>
  );
}
