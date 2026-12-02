import type { FindResponse } from "@/lib/ai/find/schemas";
import { formatCategory, formatSemester, isLinkableSource } from "@/lib/ai/find/view";

export default function TrackRecommendation({ recommendation }: { recommendation: FindResponse["recommendations"][number] }) {
  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 [overflow-wrap:anywhere] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{recommendation.college}</p>
          <h3 className="mt-1 text-xl font-bold text-emerald-950">{recommendation.track_name}</h3>
        </div>
        <p className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">맞는 정도 · {recommendation.fit}</p>
      </div>
      <h4 className="mt-6 text-sm font-semibold">추천한 이유</h4>
      <ul className="mt-2 space-y-3 text-sm leading-relaxed text-slate-700">
        {recommendation.reasons.map((reason, index) => <li key={index} className="whitespace-pre-wrap">{reason.text}</li>)}
      </ul>
      <h4 className="mt-6 text-sm font-semibold">관련 과목</h4>
      {recommendation.courses.length === 0 ? <p className="mt-2 text-sm text-slate-500">아직 관련 과목 정보가 없어요.</p> : <ul className="mt-2 divide-y divide-slate-100">
        {recommendation.courses.map((course, index) => <li key={`${course.course_code}-${index}`} className="py-3">
          <p className="font-medium">{course.course_name}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{formatCategory(course.category)} · {course.credits}학점<br />권장 {formatSemester(course.year, course.semester)}</p>
        </li>)}
      </ul>}
      <div className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
        <p>출처 · 기준일 {recommendation.as_of}</p>
        <ul className="mt-2 space-y-1">
          {recommendation.sources.map((source, index) => <li key={index}>{isLinkableSource(source)
            ? <a href={source} target="_blank" rel="noopener noreferrer" className="rounded text-emerald-800 underline underline-offset-2 focus-visible:outline-2">{source}<span className="sr-only"> (새 탭)</span></a>
            : <span>{source}</span>}</li>)}
        </ul>
      </div>
      <button type="button" disabled className="mt-6 min-h-12 w-full rounded-xl bg-slate-100 px-3 py-3 text-sm font-semibold text-slate-500">이 트랙으로 로드맵 만들기 <span className="block text-xs font-normal">준비 중</span></button>
    </article>
  );
}
