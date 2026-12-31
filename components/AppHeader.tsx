import Link from "next/link";
import { Suspense } from "react";
import AppHeaderMenu from "./AppHeaderMenu";
import SectionNav from "./layout/SectionNav";

export default function AppHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto hidden max-w-6xl justify-end gap-4 px-4 pt-3 text-[13px] text-ink-muted sm:px-8 md:flex">
        <Link href="/roadmaps" className="hover:text-brand">다른 학생 로드맵</Link>
        <span aria-hidden="true" className="text-line">|</span>
        <Link href="/me" className="hover:text-brand">내 정보</Link>
      </div>
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-10 px-4 py-3 md:grid-cols-[auto_1fr] md:pt-1 md:pb-4 sm:px-8">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {/* 로고: 4학년 × 2학기 = 네모 8칸. 홈 학기 띠와 같은 네모다. */}
          <svg aria-hidden="true" width="46" height="22" viewBox="0 0 46 22" className="shrink-0">
            {[0, 1, 2, 3].map((x) => [0, 1].map((y) => {
              const done = x < 2 || (x === 2 && y === 0);
              return <rect key={`${x}-${y}`} x={x * 12 + 0.75} y={y * 12 + 0.75} width="8.5" height="8.5" fill={done ? "#0b4da2" : "#ffffff"} stroke="#0b4da2" strokeWidth="1.5" />;
            }))}
          </svg>
          <span className="flex flex-col leading-none">
            <span className="text-[22px] font-extrabold tracking-tight text-brand-strong">길잡이</span>
            <span className="mt-1 text-[11px] text-ink-muted">한성대 진로로드맵</span>
          </span>
        </Link>
        <Suspense fallback={null}>
          <AppHeaderMenu />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <SectionNav />
      </Suspense>
    </header>
  );
}
