import Link from "next/link";

export default function TrackNotFound() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <h1 className="text-xl font-semibold">트랙을 찾을 수 없어요</h1>
      <div className="mt-4 flex flex-wrap gap-4">
        <Link href="/tracks" className="inline-flex min-h-11 items-center rounded text-brand underline focus-visible:outline-2 focus-visible:outline-offset-4">
          트랙 목록 보기
        </Link>
        <Link href="/find" className="inline-flex min-h-11 items-center rounded text-brand underline focus-visible:outline-2 focus-visible:outline-offset-4">
          트랙 찾기
        </Link>
      </div>
    </main>
  );
}
