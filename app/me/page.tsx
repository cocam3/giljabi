import type { Metadata } from "next";
import Link from "next/link";
import ProfileClient from "./ProfileClient";

export const metadata: Metadata = { title: "기본 정보 — 길잡이" };

export default function ProfilePage() {
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
      <Link href="/" className="text-sm font-medium text-emerald-800 underline underline-offset-4">← 홈으로</Link>
      <header className="mt-8">
        <h1 className="text-3xl font-bold tracking-tight text-emerald-950">기본 정보</h1>
        <p className="mt-3 leading-relaxed text-slate-600">입학년도와 지금 학기를 알려 주면 로드맵에서 지난 학기와 이번 학기를 나눠 보여 줘요.</p>
      </header>
      <ProfileClient />
      {/* T-033: 사용 기록 동의 스위치 자리. 로그인·저장 위치 안내는 ProfileClient 의 AccountSection 이 한다. */}
      <Link href="/privacy" className="mt-8 inline-block text-sm font-medium text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">개인정보처리방침</Link>
    </main>
  );
}
