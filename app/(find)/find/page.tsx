import Link from "next/link";
import FindForm from "@/components/find/FindForm";

export default function FindPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <Link href="/" className="rounded text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">홈</Link>
      <header className="mb-8 mt-8">
        <p className="text-sm font-semibold text-emerald-700">찾다 · 나에게 맞는 트랙</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">어떤 일을 하고 싶나요?</h1>
        <p className="mt-4 leading-relaxed text-slate-600">희망 직무나 채용공고로 트랙을 찾고, 추천한 이유와 관련 과목을 살펴보세요.</p>
      </header>
      <FindForm />
      <Link href="/roadmaps" className="mt-6 inline-flex min-h-11 items-center rounded text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 둘러보기</Link>
    </main>
  );
}
