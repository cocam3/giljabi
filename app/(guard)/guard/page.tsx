import type { Metadata } from "next";
import TermStatus from "@/components/guard/TermStatus";
import PageTitle from "@/components/layout/PageTitle";

export const metadata: Metadata = { title: "이번 학기 현황 — 길잡이" };

export default function GuardPage() {
  return (
    <main>
      <PageTitle title="이번 학기 현황" crumbs={[{ label: "지키다", href: "/guard" }, { label: "이번 학기 현황" }]}
        description="대표 로드맵의 이번 학기 칸을 체크하며 계획대로 하고 있는지 봐요." />
      <div className="mx-auto max-w-3xl px-4 pb-12 sm:px-8">
      <TermStatus />
      </div>
    </main>
  );
}
