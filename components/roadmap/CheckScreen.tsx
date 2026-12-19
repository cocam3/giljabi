"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Course, Requirement, Track } from "@/lib/data/schemas";
import {
  applicableRequirements,
  creditNotices,
  JUDGEMENT_NOT_READY,
  requirementCardView,
  requirementTitle,
  riskNotice,
} from "@/lib/roadmap/checkView";
import type { CheckJudgement } from "@/lib/roadmap/checkView";
import type { NonCreditChecks, Profile, Roadmap } from "@/lib/roadmap";
import { summarizeCredits } from "@/lib/rules";
import ProgressBars from "./ProgressBars";
import CreditTable from "./CreditTable";
import RequirementCard from "./RequirementCard";
import NonCreditCard from "./NonCreditCard";
import { useRoadmapRepository } from "./useRoadmapRepository";

export default function CheckScreen({
  roadmapId,
  courses,
  tracks,
  requirements,
  rulesMissing,
  judgement = JUDGEMENT_NOT_READY,
}: {
  roadmapId: string;
  courses: Course[];
  tracks: Track[];
  requirements: Requirement[];
  rulesMissing: boolean;
  judgement?: CheckJudgement;
}) {
  const repository = useRoadmapRepository();
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checks, setChecks] = useState<NonCreditChecks>({});
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async () => {
    if (!repository) return;
    try {
      const [nextRoadmap, nextProfile, nextChecks] = await Promise.all([
        repository.getRoadmap(roadmapId),
        repository.getProfile(),
        repository.getNonCreditChecks(),
      ]);
      setRoadmap(nextRoadmap);
      setProfile(nextProfile);
      setChecks(nextChecks);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoaded(true);
    }
  }, [repository, roadmapId]);

  useEffect(() => {
    queueMicrotask(() => {
      void refresh();
    });
  }, [refresh]);

  const summary = useMemo(
    () => roadmap ? summarizeCredits(roadmap, courses) : null,
    [roadmap, courses],
  );

  async function saveCheck(ruleId: string, done: boolean) {
    const previous = checks[ruleId] === true;
    setChecks((old) => ({ ...old, [ruleId]: done }));
    try {
      if (!repository) throw new Error();
      await repository.setNonCreditCheck(ruleId, done);
    } catch (error) {
      setChecks((old) => ({ ...old, [ruleId]: previous }));
      throw error;
    }
  }

  if (!repository || !loaded) return <p>불러오는 중…</p>;

  if (loadError) {
    return <p role="alert" className="text-sm text-red-700">정보를 불러오지 못했어요. 새로 고쳐 주세요.</p>;
  }

  if (!roadmap) {
    return (
      <section className="rounded-xl border border-slate-200 p-6">
        <p className="font-semibold">로드맵을 찾을 수 없어요</p>
        <Link
          href="/plan"
          className="mt-3 inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          내 로드맵 목록으로
        </Link>
      </section>
    );
  }

  if (!summary) return null;

  const chosen = profile
    ? applicableRequirements(requirements, profile.admissionYear, roadmap.track1Id, roadmap.track2Id)
    : [];
  const notices = creditNotices(summary, roadmap);
  const trackSummaries = [summary.track1, ...(summary.track2 ? [summary.track2] : [])];
  const riskMessage = riskNotice(judgement);

  return (
    <div className="space-y-6">
      <Link
        href={`/plan/${roadmap.id}`}
        className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        로드맵 편집으로
      </Link>
      <div>
        <p className="text-sm text-slate-600">{roadmap.name}</p>
        <h1 className="text-2xl font-bold">졸업요건·달성률</h1>
      </div>
      <ProgressBars total={summary.total} />
      {rulesMissing ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          아직 학교 데이터가 없어요. 데이터가 들어오면 졸업요건과 이수구분별 학점을 보여 줘요.
        </p>
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-xl font-bold">졸업요건</h2>
            {!profile ? (
              <div>
                <p>입학년도를 알려 주면 내 졸업요건을 보여 줘요</p>
                <Link
                  href="/me"
                  className="inline-flex min-h-11 items-center text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  기본 정보 입력하기
                </Link>
              </div>
            ) : chosen.length === 0 ? (
              <p>내 입학년도의 졸업요건 데이터가 아직 없어요</p>
            ) : (
              <>
                {riskMessage && (
                  <p className="mb-3 rounded-lg bg-amber-50 p-3">{riskMessage}</p>
                )}
                <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {chosen.map((row) => row.type === "비학점" ? (
                    <NonCreditCard
                      key={row.rule_id}
                      row={row}
                      title={requirementTitle(row, tracks)}
                      checked={checks[row.rule_id] === true}
                      onChange={saveCheck}
                    />
                  ) : (
                    <RequirementCard
                      key={row.rule_id}
                      row={row}
                      view={requirementCardView(row, tracks, judgement)}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-xl font-bold">이수구분별 학점</h2>
            <div className="grid gap-5 md:grid-cols-2">
              {trackSummaries.map((trackSummary) => (
                <CreditTable
                  key={trackSummary.trackId}
                  summary={trackSummary}
                  track={tracks.find((track) => track.track_id === trackSummary.trackId)}
                />
              ))}
            </div>
            <div className="mt-4 space-y-3 break-words text-sm">
              {summary.otherCourses.withPlanned > 0 && (
                <p>
                  기타 과목 {summary.otherCourses.completed}학점(계획 포함 {summary.otherCourses.withPlanned}학점)은 총 학점에만 들어가요
                </p>
              )}
              <p>
                총 학점 완료 {summary.total.completed}학점 · 계획 포함 {summary.total.withPlanned}학점
              </p>
              {notices.shared.length > 0 && (
                <div>
                  <p>
                    두 트랙에 모두 있는 과목 {notices.shared.length}개는 두 트랙에 다 더했어요. 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요.
                  </p>
                  <ul className="list-disc pl-5">
                    {notices.shared.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
                  </ul>
                </div>
              )}
              {notices.needsCheck.length > 0 && (
                <div>
                  <p>내 1·2트랙 교육과정에 없는 과목 {notices.needsCheck.length}개 — 확인 필요</p>
                  <ul className="list-disc pl-5">
                    {notices.needsCheck.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
                  </ul>
                </div>
              )}
              {notices.dataIssues.length > 0 && (
                <div>
                  <p>학교 데이터 확인 필요</p>
                  <ul className="list-disc pl-5">
                    {notices.dataIssues.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
