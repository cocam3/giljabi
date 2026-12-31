"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDemoRoadmapRepository } from "@/components/roadmap/useDemoRoadmapRepository";
import { DEMO_ROADMAP_ID, openDemoRoadmap } from "@/components/roadmap/demoRoadmap";

export default function DemoStartButton({ variant = "default" }: { variant?: "default" | "onDark" | "outline" } = {}) {
  const repository = useDemoRoadmapRepository(DEMO_ROADMAP_ID);
  const router = useRouter();
  const starting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (!repository || starting.current) return;
    starting.current = true;
    setBusy(true);
    setError("");
    try {
      const id = await openDemoRoadmap(repository);
      router.push(`/plan/${encodeURIComponent(id)}`);
    } catch {
      setError("예시 로드맵을 열지 못했어요. 이 브라우저의 저장 공간과 연결을 확인하고 다시 눌러 주세요.");
    } finally {
      starting.current = false;
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={!repository || busy}
        aria-busy={busy}
        onClick={() => void start()}
        className={variant === "onDark" ? "min-h-12 rounded-md border border-white/70 px-6 py-3 font-bold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50" : variant === "outline" ? "min-h-12 rounded-md border border-brand bg-white px-6 py-3 font-bold text-brand hover:bg-brand hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus disabled:opacity-50" : "min-h-12 rounded-md bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus disabled:opacity-50"}
      >
        {busy ? "예시 로드맵 여는 중…" : "로그인 없이 바로 써 보기"}
      </button>
      <p className={variant === "onDark" ? "mt-2 text-sm text-white/75" : "mt-2 text-sm text-ink-muted"}>예시 데이터로 시작해요. 고친 내용은 이 기기에만 저장돼요.</p>
      {error && <p role="alert" className={variant === "onDark" ? "mt-2 text-sm font-semibold text-red-100" : "mt-2 text-sm text-danger"}>{error}</p>}
    </div>
  );
}
