import Link from "next/link";
import { Suspense } from "react";
import AppHeaderMenu from "./AppHeaderMenu";

export default function AppHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-8 px-4 py-3 md:grid-cols-[auto_1fr] sm:px-8">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-md bg-brand text-lg font-black text-white">길</span>
          <span className="flex flex-col leading-none">
            <span className="text-xl font-extrabold tracking-tight text-brand-strong">길잡이</span>
            <span className="mt-1 text-[10px] font-bold tracking-wider text-ink-muted">HSU CAREER ROADMAP</span>
          </span>
        </Link>
        <Suspense fallback={null}>
          <AppHeaderMenu />
        </Suspense>
      </div>
    </header>
  );
}
