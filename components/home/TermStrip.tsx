import { termLabel, type Roadmap, type TermKey } from "@/lib/roadmap";

const regularTerms: TermKey[] = ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"];

// 홈의 "학기 띠": 예시 로드맵을 학기마다 네모로 보여 준다. 네모 하나가 항목(과목·활동) 하나다.
export default function TermStrip({ roadmap, trackNames, currentTerm, tone = "blue" }: { roadmap: Roadmap; trackNames: string; currentTerm: TermKey | null; tone?: "blue" | "navy" }) {
  return (
    <section aria-labelledby="home-strip" className={`${tone === "navy" ? "bg-brand-strong" : "bg-brand"} text-white`}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="home-strip" className="text-sm">
            <span className="font-bold">예시 로드맵</span>
            <span className="ml-2 text-white/80">{trackNames}</span>
          </h2>
          <p className="flex items-center gap-3 text-xs text-white/80">
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 bg-white" />완료</span>
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 border border-white/70" />계획</span>
            <span>네모 하나가 과목·활동 하나</span>
          </p>
        </div>
        <ol className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
          {regularTerms.map((term) => {
            const items = roadmap.items.filter((item) => item.term === term);
            const done = items.filter((item) => item.completed).length;
            const isCurrent = term === currentTerm;
            return (
              <li key={term} className={`border-t-2 pt-2 ${isCurrent ? "border-accent" : "border-white/40"}`}>
                <p className={`text-xs font-bold ${isCurrent ? "text-accent" : "text-white"}`}>
                  {termLabel(term)}
                  {isCurrent && <span className="ml-1 font-normal">· 이번 학기</span>}
                </p>
                <div aria-hidden="true" className="mt-2 flex min-h-9 flex-wrap content-start gap-[3px]">
                  {items.map((item) => (
                    <span key={item.id} className={`size-3.5 ${item.completed ? "bg-white" : "border border-white/70"}`} />
                  ))}
                </div>
                <p className="mt-1 text-xs text-white/75">{items.length}개<span className="sr-only"> 가운데 완료 {done}개</span></p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
