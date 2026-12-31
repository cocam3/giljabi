import { termLabel, type Roadmap, type TermKey } from "@/lib/roadmap";

const regularTerms: TermKey[] = ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"];

// 홈 맨 위의 "학기 띠": 예시 로드맵을 학기마다 네모로 보여 준다. 네모 하나가 항목(과목·활동) 하나다.
export default function TermStrip({ roadmap, trackNames, currentTerm }: { roadmap: Roadmap; trackNames: string; currentTerm: TermKey | null }) {
  return (
    <section aria-labelledby="home-strip" className="mt-8 border-t border-line pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="home-strip" className="text-sm text-ink">
          <span className="font-bold">예시 로드맵</span>
          <span className="ml-2 text-ink-muted">{trackNames}</span>
        </h2>
        <p className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 bg-brand" />완료</span>
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 border border-hsu-400 bg-white" />계획</span>
          <span>네모 하나가 과목·활동 하나</span>
        </p>
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
        {regularTerms.map((term) => {
          const items = roadmap.items.filter((item) => item.term === term);
          const done = items.filter((item) => item.completed).length;
          const isCurrent = term === currentTerm;
          return (
            <li key={term} className={`border-t-2 pt-2 ${isCurrent ? "border-brand" : "border-ink"}`}>
              <p className={`text-xs font-bold ${isCurrent ? "text-brand" : "text-ink"}`}>
                {termLabel(term)}
                {isCurrent && <span className="ml-1 font-normal">· 이번 학기</span>}
              </p>
              <div aria-hidden="true" className="mt-2 flex min-h-9 flex-wrap content-start gap-1">
                {items.map((item) => (
                  <span key={item.id} className={`size-4 ${item.completed ? "bg-brand" : "border border-hsu-400 bg-white"}`} />
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-muted">{items.length}개<span className="sr-only"> 가운데 완료 {done}개</span></p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
