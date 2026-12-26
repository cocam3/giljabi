import Link from "next/link";
import { Suspense } from "react";
import AppHeaderMenu from "./AppHeaderMenu";

export default function AppHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-6 px-4 py-3 md:grid-cols-[auto_1fr] sm:px-8">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center rounded-lg text-2xl font-bold text-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          길잡이
        </Link>
        <Suspense fallback={null}>
          <AppHeaderMenu />
        </Suspense>
      </div>
    </header>
  );
}
