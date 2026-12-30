import type { JudgementReasonView } from "@/lib/roadmap/checkView";
import { termLabel } from "@/lib/roadmap/view";

export default function JudgementReason({ reason }: { reason: JudgementReasonView }) {
  return (
    <>
    <details className="mt-3 min-w-0 rounded-md border border-line px-3 text-sm [overflow-wrap:anywhere] open:pb-3">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-hsu-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
        근거 보기
      </summary>
      <div className="mt-2 space-y-4">
        <p className="font-semibold">{reason.comparisonText}</p>
        {reason.trackReason && <p>{reason.trackReason}</p>}
        {reason.categories.length > 0 && (
          <div>
            <h4 className="font-semibold">판정 기준 트랙의 이수구분별 학점</h4>
            <ul className="mt-2 space-y-2">
              {reason.categories.map((category) => (
                <li key={category.label}>
                  <p>{category.label}</p>
                  <p>완료 {category.completed}학점 · 계획 포함 {category.withPlanned}학점</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {reason.hasData && (
          <div>
            <h4 className="font-semibold">이 요건에 세어진 과목</h4>
            {reason.courses.length === 0 ? <p className="mt-2">아직 세어진 과목이 없어요</p> : (
              <ul className="mt-2 space-y-3">
                {reason.courses.map((course) => (
                  <li key={course.itemId} className="rounded bg-slate-50 p-2">
                    <p className="font-medium">{course.name}</p>
                    <p>{course.category} · {course.credits}학점 · {termLabel(course.term)} · {course.completed ? "완료" : "계획"}</p>
                    {course.countedInText && <p className="text-slate-600">{course.countedInText}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {reason.note && <p className="text-xs whitespace-pre-wrap text-slate-600">{reason.note}</p>}
      </div>
    </details>
    {/* 출처·기준일은 펼치지 않아도 늘 보인다 (2junewoo #126 리뷰) */}
    <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-600 [overflow-wrap:anywhere]">
      <span>출처</span>
      <a href={reason.source} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
        학교 페이지
      </a>
      <span>· 기준일 {reason.asOf}</span>
    </p>
    </>
  );
}
