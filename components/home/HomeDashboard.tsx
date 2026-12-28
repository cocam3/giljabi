"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { RuleData } from "@/lib/data";
import { judgeGraduation, type GraduationResult } from "@/lib/rules";
import { termLabel, type Profile, type Roadmap, type TermKey } from "@/lib/roadmap";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import { isDemoRoadmapId, readDemoProfile } from "@/components/roadmap/demoRoadmap";

type Loaded = { roadmap: Roadmap | null; profile: Profile | null; count: number; isPrimary?: boolean };

export default function HomeDashboard({ rules }: { rules: RuleData | null }) {
  const repository = useRoadmapRepository();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!repository) return;
    let active = true;
    void (async () => {
      try {
        const [list, primaryId, profile] = await Promise.all([
          repository.listRoadmaps(),
          repository.getPrimaryRoadmapId(),
          repository.getProfile(),
        ]);
        const primary = list.find((item) => item.id === primaryId) ?? null;
        const roadmap = primary ?? list[0] ?? null;
        // 예시 로드맵은 예시 기본 정보로 판정한다. 학생 자신의 기본 정보는 건드리지 않는다.
        const usedProfile = roadmap && isDemoRoadmapId(roadmap.id) ? readDemoProfile() ?? profile : profile;
        if (active) setLoaded({ roadmap, profile: usedProfile, count: list.length, isPrimary: primary !== null });
      } catch {
        if (active) setLoaded({ roadmap: null, profile: null, count: 0, isPrimary: false });
      }
    })();
    return () => { active = false; };
  }, [repository]);

  const result = useMemo<GraduationResult | null>(() => {
    if (!rules || !loaded?.roadmap) return null;
    return judgeGraduation({ roadmap: loaded.roadmap, admissionYear: loaded.profile?.admissionYear ?? null, rules });
  }, [rules, loaded]);

  if (!loaded) {
    return <div aria-hidden="true" className="mt-8 mt-12 h-40 animate-pulse rounded-lg border border-line bg-surface" />;
  }
  if (!loaded.roadmap) return <EmptyDashboard hasProfile={loaded.profile !== null} />;

  const { roadmap, profile } = loaded;
  const trackName = (id: string | null) => (id ? rules?.tracks.find((track) => track.track_id === id)?.name ?? id : null);
  const currentTerm = profile ? (`${profile.currentYear}-${profile.currentSemester}` as TermKey) : null;
  const termItems = currentTerm ? roadmap.items.filter((item) => item.term === currentTerm) : [];
  const termDone = termItems.filter((item) => item.completed).length;
  const total = result?.requirements.find((row) => row.type === "총학점");
  const credits = result?.credits.total;
  const judged = result?.requirements.filter((row) => row.status !== null) ?? [];
  const unmet = judged.filter((row) => row.status === "short");
  const items = result?.progress.roadmapItems;

  return (
    <section aria-labelledby="dashboard-title" className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 id="dashboard-title" className="flex items-center gap-2 text-[22px] font-extrabold text-ink"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>내 진로로드맵 한눈에 보기</h2>
          <p className="mt-1 text-sm text-ink-muted">{loaded.isPrimary ? "대표" : "가장 최근"} 로드맵 「{roadmap.name}」 기준이에요.</p>
        </div>
        <Link href={`/plan/${encodeURIComponent(roadmap.id)}`} className="inline-flex min-h-11 items-center rounded-md bg-brand px-5 font-bold text-white hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus">
          로드맵 이어서 짜기
        </Link>
      </div>

      {!profile && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-hsu-200 bg-brand-soft p-4">
          <p className="text-sm text-ink"><strong className="font-extrabold">입학년도와 지금 학기</strong>를 넣으면 졸업학점·졸업요건·이번 학기 할 일을 보여 줘요.</p>
          <Link href="/me" className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 text-sm font-bold text-white hover:bg-hsu-900">기본 정보 넣기</Link>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
          <h3 className="text-sm font-bold text-brand">내 전공 설계</h3>
          <dl className="mt-3 space-y-3">
            <SummaryRow label="희망 진로" value={roadmap.career || "아직 안 정했어요"} muted={!roadmap.career} />
            <SummaryRow label="1트랙" value={trackName(roadmap.track1Id) ?? "-"} />
            <SummaryRow label="2트랙" value={trackName(roadmap.track2Id) ?? "아직 안 정했어요"} muted={!roadmap.track2Id} />
            <SummaryRow label="지금" value={profile ? `${profile.currentYear}학년 ${profile.currentSemester}학기` : "기본 정보를 넣으면 보여요"} muted={!profile} />
          </dl>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
          <h3 className="text-sm font-bold text-brand">졸업학점</h3>
          {total && credits ? (
            <>
              <p className="mt-3 text-4xl font-bold text-brand-strong">
                {credits.withPlanned}<span className="text-lg font-semibold text-ink-muted"> / {total.required}학점</span>
              </p>
              <p className="mt-1 text-sm text-ink-muted">들은 과목 {credits.completed}학점 · 계획 포함 {credits.withPlanned}학점</p>
              <StackedBar completed={credits.completed} planned={credits.withPlanned} required={total.required} />
              <Legend />
            </>
          ) : credits ? (
            <>
              <p className="mt-3 text-4xl font-bold text-brand-strong">{credits.withPlanned}<span className="text-lg font-semibold text-ink-muted">학점 계획</span></p>
              <p className="mt-1 text-sm text-ink-muted">들은 과목 {credits.completed}학점 · 입학년도를 넣으면 필요한 학점과 비교해요.</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">입학년도를 넣으면 졸업학점을 계산해요.</p>
          )}
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
          <h3 className="text-sm font-bold text-brand">졸업요건</h3>
          {judged.length > 0 && roadmap ? (
            <>
              <p className="mt-3 text-4xl font-bold text-brand-strong">
                {judged.length - unmet.length}<span className="text-lg font-semibold text-ink-muted"> / {judged.length}개 충족</span>
              </p>
              <p className="mt-1 text-sm text-ink-muted">계획까지 다 채우면 충족되는 요건을 세었어요.</p>
              {unmet.length > 0 ? (
                <p className="mt-4 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">부족한 요건 {unmet.length}개가 있어요.</p>
              ) : (
                <p className="mt-4 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-strong">계획대로면 모든 요건을 채워요.</p>
              )}
              <Link href={`/plan/${encodeURIComponent(roadmap.id)}/check`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">졸업요건 자세히 보기 →</Link>
            </>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">입학년도를 넣으면 졸업요건을 판정해요.</p>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold text-ink">{currentTerm ? `이번 학기 할 일 · ${termLabel(currentTerm)}` : "이번 학기 할 일"}</h3>
            {termItems.length > 0 && <span className="rounded-sm bg-brand px-2 py-1 text-xs font-bold text-white">{termDone}/{termItems.length} 완료</span>}
          </div>
          {termItems.length > 0 ? (
            <ul className="mt-3 divide-y divide-line">
              {termItems.slice(0, 5).map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2.5">
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${item.completed ? "border-brand bg-brand text-white" : "border-slate-300"}`}>
                    {item.completed && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><path d="m5 12 5 5 9-10" /></svg>}
                  </span>
                  <span className={`min-w-0 [overflow-wrap:anywhere] ${item.completed ? "text-ink-muted line-through" : "text-ink"}`}>{itemName(item)}</span>
                  <span className="sr-only">{item.completed ? "완료" : "할 일"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">{currentTerm ? "이번 학기 칸이 비어 있어요. 로드맵에 과목이나 활동을 넣어 보세요." : "기본 정보에서 지금 학년·학기를 넣으면 보여요."}</p>
          )}
          <Link href="/guard" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand hover:underline">이번 학기 현황 보기 →</Link>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 sm:p-6">
          <h3 className="font-bold text-ink">학기별 로드맵</h3>
          <ol className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
            {(["1-1", "1-2", "2-1", "2-2", "3-1", "3-2", "4-1", "4-2"] as TermKey[]).map((term) => {
              const count = roadmap.items.filter((item) => item.term === term).length;
              const isCurrent = term === currentTerm;
              return (
                <li key={term} className={`rounded-md border px-2 py-3 text-center ${isCurrent ? "border-brand bg-brand-soft" : "border-line"}`}>
                  <p className={`text-xs font-semibold ${isCurrent ? "text-brand-strong" : "text-ink-muted"}`}>{termLabel(term).replace("학년 ", "-").replace("학기", "")}</p>
                  <p className="mt-1 text-xl font-bold text-ink">{count}</p>
                  <p className="text-xs text-ink-muted">개</p>
                </li>
              );
            })}
          </ol>
          {items && <p className="mt-3 text-sm text-ink-muted">전체 항목 {items.total}개 중 {items.done}개를 끝냈어요.</p>}
        </div>
      </div>
    </section>
  );
}

function itemName(item: Roadmap["items"][number]): string {
  return item.kind === "course" ? item.courseName : item.name;
}

function SummaryRow({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2 last:border-0 last:pb-0">
      <dt className="shrink-0 text-sm text-ink-muted">{label}</dt>
      <dd className={`min-w-0 text-right font-semibold [overflow-wrap:anywhere] ${muted ? "text-sm text-slate-400" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

function StackedBar({ completed, planned, required }: { completed: number; planned: number; required: number }) {
  const done = required === 0 ? 100 : Math.min(100, (completed / required) * 100);
  const plan = required === 0 ? 0 : Math.min(100 - done, ((planned - completed) / required) * 100);
  return (
    <div role="img" aria-label={`졸업학점 ${required}학점 중 들은 과목 ${completed}학점, 계획 포함 ${planned}학점`} className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-brand" style={{ width: `${done}%` }} />
      <div className="h-full bg-hsu-300" style={{ width: `${Math.max(0, plan)}%` }} />
    </div>
  );
}

function Legend() {
  return (
    <div className="mt-2 flex gap-4 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-brand" />들은 과목</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-hsu-300" />계획</span>
    </div>
  );
}

function EmptyDashboard({ hasProfile }: { hasProfile: boolean }) {
  const steps = [
    { n: 1, title: "기본 정보 넣기", desc: "입학년도와 지금 학년·학기", href: "/me", done: hasProfile },
    { n: 2, title: "로드맵 만들기", desc: "관심 있는 1트랙(·2트랙)을 골라요", href: "/plan", done: false },
    { n: 3, title: "졸업요건 확인", desc: "무엇이 얼마나 남았는지 봐요", href: "/plan", done: false },
  ];
  const next = steps.find((step) => !step.done) ?? steps[0];
  return (
    <section aria-labelledby="start-title" className="mt-12 rounded-lg border border-line border-t-2 border-t-brand bg-white p-5 sm:p-8">
      <h2 id="start-title" className="text-xl font-extrabold text-ink">처음이라면 이 순서로 해 보세요</h2>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {steps.map((step) => (
          <li key={step.n}>
            <Link href={step.href} className={`flex h-full items-start gap-3 rounded-md border p-4 hover:border-brand ${step.n === next.n ? "border-brand bg-brand-soft" : "border-line"}`}>
              <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${step.done ? "bg-brand text-white" : step.n === next.n ? "bg-brand text-white" : "bg-slate-100 text-ink-muted"}`}>{step.done ? "✓" : step.n}</span>
              <span>
                <span className="block font-extrabold text-ink">{step.title}{step.done && <span className="sr-only"> (완료)</span>}</span>
                <span className="mt-0.5 block text-sm text-ink-muted">{step.desc}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <Link href={next.href} className="mt-5 inline-flex min-h-11 items-center rounded-md bg-brand px-5 font-bold text-white hover:bg-hsu-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus">
        {next.n}단계: {next.title} →
      </Link>
    </section>
  );
}
