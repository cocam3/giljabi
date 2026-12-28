import type { Metadata } from "next";
import Link from "next/link";
import ProfileClient from "./ProfileClient";
import PageTitle from "@/components/layout/PageTitle";

export const metadata: Metadata = { title: "기본 정보 — 길잡이" };

export default function ProfilePage() {
  return (
    <main>
      <PageTitle title="기본 정보" crumbs={[{ label: "내 정보", href: "/me" }, { label: "기본 정보" }]}
        description="입학년도와 지금 학기를 알려 주면 로드맵에서 지난 학기와 이번 학기를 나눠 보여 줘요." />
      <div className="mx-auto max-w-3xl px-4 pb-12 sm:px-8">
      <ProfileClient />
      {/* T-033: 사용 기록 동의 스위치 자리. 로그인·저장 위치 안내는 ProfileClient 의 AccountSection 이 한다. */}
      <Link href="/privacy" className="mt-8 inline-block text-sm font-medium text-hsu-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700">개인정보처리방침</Link>
      </div>
    </main>
  );
}
