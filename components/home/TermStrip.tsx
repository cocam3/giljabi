import type { Roadmap, TermKey } from "@/lib/roadmap";
import TermSquares from "./TermSquares";

// 홈의 "학기 띠": 예시 로드맵을 파란 띠 위에 학기마다 네모로 보여 준다.
export default function TermStrip({ roadmap, trackNames, currentTerm }: { roadmap: Roadmap; trackNames: string; currentTerm: TermKey | null }) {
  return (
    <section aria-labelledby="home-strip" className="bg-brand text-white">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="home-strip" className="text-sm">
            <span className="font-bold">예시 로드맵</span>
            <span className="ml-2 text-white/80">{trackNames}</span>
          </h2>
          <p className="flex items-center gap-3 text-xs text-white/80">
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 bg-white" />완료</span>
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 border border-white/70" />계획</span>
            <span className="inline-flex items-center gap-1 lg:hidden"><span aria-hidden="true" className="h-0.5 w-3 bg-accent" />이번 학기</span>
            <span>네모 하나가 과목·활동 하나</span>
          </p>
        </div>
        <TermSquares roadmap={roadmap} currentTerm={currentTerm} tone="onBlue" />
      </div>
    </section>
  );
}
