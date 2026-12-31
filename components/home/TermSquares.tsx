import { termLabel, type Roadmap, type TermKey } from "@/lib/roadmap";

const regularTerms: TermKey[] = ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"];

// 로드맵을 학기마다 네모로 보여 준다. 네모 하나가 항목(과목·활동) 하나, 채운 네모가 완료다.
// 파란 띠 위(onBlue)와 흰 바탕(light) 두 곳에서 쓴다.
export default function TermSquares({ roadmap, currentTerm, tone, compact = false }: { roadmap: Roadmap; currentTerm: TermKey | null; tone: "onBlue" | "light"; compact?: boolean }) {
  const onBlue = tone === "onBlue";
  const filled = onBlue ? "bg-white" : "bg-brand";
  const empty = onBlue ? "border border-white/70" : "border border-hsu-400 bg-white";
  return (
    <ol className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-8">
      {regularTerms.map((term) => {
        const items = roadmap.items.filter((item) => item.term === term);
        const done = items.filter((item) => item.completed).length;
        const isCurrent = term === currentTerm;
        const rule = isCurrent ? (onBlue ? "border-accent" : "border-brand") : onBlue ? "border-white/40" : "border-ink";
        const label = isCurrent ? (onBlue ? "text-accent" : "text-brand") : onBlue ? "text-white" : "text-ink";
        return (
          <li key={term} className={`border-t-2 pt-2 ${rule}`}>
            <p className={`text-xs font-bold ${label}`}>
              {compact ? <><span aria-hidden="true">{term}</span><span className="sr-only">{termLabel(term)}</span></> : termLabel(term)}
              {isCurrent && (compact ? <span className="sr-only"> (이번 학기)</span> : <><span className="ml-1 hidden font-normal lg:inline">· 이번 학기</span><span className="sr-only lg:hidden"> (이번 학기)</span></>)}
            </p>
            <div aria-hidden="true" className="mt-2 flex min-h-9 flex-wrap content-start gap-[3px]">
              {items.map((item) => (
                <span key={item.id} className={`size-3.5 ${item.completed ? filled : empty}`} />
              ))}
            </div>
            <p className={`mt-1 text-xs ${onBlue ? "text-white/75" : "text-ink-muted"}`}>{items.length}개<span className="sr-only"> 가운데 완료 {done}개</span></p>
          </li>
        );
      })}
    </ol>
  );
}
