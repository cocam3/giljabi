import type { Metadata } from "next";
import Link from "next/link";
import TermStatus from "@/components/guard/TermStatus";

export const metadata: Metadata = { title: "이번 학기 현황 — 길잡이" };

export default function GuardPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center text-sm font-medium text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        ← 홈으로
      </Link>
      <header className="mt-8">
        <h1 className="text-3xl font-bold tracking-tight text-emerald-950">
          이번 학기 현황
        </h1>
        <p className="mt-3 leading-relaxed text-slate-600">
          대표 로드맵의 이번 학기 칸을 체크하며 계획대로 하고 있는지 봐요.
        </p>
      </header>
      <TermStatus />
    </main>
  );
}
