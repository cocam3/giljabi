"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Course, MicroDegree, Requirement, RuleData, Track } from "@/lib/data/schemas";
import {
  applicableRequirements,
  creditNotices,
  fillCourseRows,
  judgementFor,
  JUDGEMENT_NOT_READY,
  microDegreeRows,
  progressView,
  toCheckJudgement,
  requirementCardView,
  requirementTitle,
  riskNotice,
  shortageText,
} from "@/lib/roadmap/checkView";
import type { CheckJudgement } from "@/lib/roadmap/checkView";
import type { NonCreditChecks, Profile, Roadmap } from "@/lib/roadmap";
import { judgeGraduation, summarizeCredits } from "@/lib/rules";
import { addItem } from "@/lib/roadmap/ops";
import { courseRowToItemInput, type CoursePanelRow } from "@/lib/roadmap/panel";
import { termLabel, visibleTermsWithItems } from "@/lib/roadmap/view";
import type { TermKey } from "@/lib/roadmap/terms";
import ProgressBars from "./ProgressBars";
import CreditTable from "./CreditTable";
import RequirementCard from "./RequirementCard";
import NonCreditCard from "./NonCreditCard";
import MicroDegreeProgressList from "./MicroDegreeProgressList";
import { useDemoRoadmapRepository } from "./useDemoRoadmapRepository";
import LocalDemoDataBanner from "./LocalDemoDataBanner";

export default function CheckScreen({
  roadmapId,
  courses,
  microDegrees,
  tracks,
  requirements,
  rulesMissing,
  judgement: previewJudgement,
}: {
  roadmapId: string;
  courses: Course[];
  microDegrees: MicroDegree[];
  tracks: Track[];
  requirements: Requirement[];
  rulesMissing: boolean;
  judgement?: CheckJudgement;
}) {
  const repository = useDemoRoadmapRepository(roadmapId);
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checks, setChecks] = useState<NonCreditChecks>({});
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [targetTerm, setTargetTerm] = useState<TermKey>("1-1");
  const [undo, setUndo] = useState<{ roadmap: Roadmap; message: string } | null>(null);
  const [duplicateMessages, setDuplicateMessages] = useState<Record<string, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});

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
      if (nextProfile) setTargetTerm(`${nextProfile.currentYear}-${nextProfile.currentSemester}` as TermKey);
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

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const admissionYear = profile?.admissionYear ?? null;
  const evaluation = useMemo(() => {
    if (!roadmap) return null;
    if (rulesMissing || previewJudgement) {
      return {
        credits: summarizeCredits(roadmap, courses),
        judgement: previewJudgement ?? JUDGEMENT_NOT_READY,
      };
    }
    const rules: RuleData = {
      courses,
      tracks,
      requirements,
      micro_degrees: microDegrees,
      competencies: [], // 졸업 판정에는 역량 데이터를 쓰지 않는다.
    };
    const result = judgeGraduation({ roadmap, admissionYear, rules });
    return {
      credits: result.credits,
      progress: progressView(result, admissionYear),
      judgement: toCheckJudgement(result),
    };
  }, [roadmap, admissionYear, rulesMissing, courses, tracks, requirements, microDegrees, previewJudgement]);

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

  /** 저장하고, 실패하면 이전 로드맵으로 되돌린 뒤 오류 글을 돌려준다. 성공이면 null */
  async function save(next: Roadmap): Promise<string | null> {
    if (!repository || !roadmap) return "저장하지 못했어요.";
    const previous = roadmap;
    setRoadmap(next);
    setSaveError("");
    try {
      await repository.saveRoadmap(next);
      return null;
    } catch (error) {
      setRoadmap(previous);
      return error instanceof Error ? error.message : "저장하지 못했어요.";
    }
  }

  async function addCourse(row: CoursePanelRow, ruleId: string) {
    if (!roadmap) return;
    setCardErrors((old) => ({ ...old, [ruleId]: "" }));
    const result = addItem(roadmap, courseRowToItemInput(row, targetTerm, crypto.randomUUID()));
    if (!result.ok) {
      setDuplicateMessages((old) => ({ ...old, [ruleId]: `이미 ${termLabel(result.existingTerm)}에 있어요` }));
      return;
    }
    setDuplicateMessages((old) => ({ ...old, [ruleId]: "" }));
    const error = await save(result.roadmap);
    // 누른 카드 안에 알려야 학생이 본다 (화면 맨 위는 보이지 않을 수 있음)
    if (error) {
      setUndo(null);
      setCardErrors((old) => ({ ...old, [ruleId]: error }));
      return;
    }
    setUndo({ roadmap, message: `${row.courseName} 항목을 ${termLabel(targetTerm)}에 넣었어요` });
  }

  async function restore() {
    if (!undo) return;
    const previous = roadmap;
    const restored = undo.roadmap;
    setUndo(null);
    if (!previous) return;
    const error = await save(restored);
    if (error) setSaveError(`되돌리지 못했어요. ${error}`);
  }

  if (!repository || !loaded) return <p>불러오는 중…</p>;

  if (loadError) {
    return <p role="alert" className="text-sm text-red-700">정보를 불러오지 못했어요. 새로 고쳐 주세요.</p>;
  }

  if (!roadmap) {
    return (
      <section className="rounded-md border border-slate-200 p-6">
        <p className="font-semibold">로드맵을 찾을 수 없어요</p>
        <Link
          href="/plan"
          className="mt-3 inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700"
        >
          내 로드맵 목록으로
        </Link>
      </section>
    );
  }

  if (!evaluation) return null;
  const { credits: summary, judgement } = evaluation;

  const chosen = profile
    ? applicableRequirements(requirements, profile.admissionYear, roadmap.track1Id, roadmap.track2Id)
    : [];
  const notices = creditNotices(summary, roadmap);
  const trackSummaries = [summary.track1, ...(summary.track2 ? [summary.track2] : [])];
  const riskMessage = riskNotice(judgement);
  const terms = visibleTermsWithItems(roadmap.showSeasonal, roadmap).map((term) => ({ term, label: termLabel(term) }));
  const microRows = microDegreeRows(judgement, microDegrees);

  return (
    <div className="space-y-6">
      <LocalDemoDataBanner roadmapId={roadmapId} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="text-sm font-bold text-brand">{roadmap.name}</p>
          <h1 className="mt-1 text-2xl font-extrabold text-ink">졸업요건·달성률</h1>
        </div>
        <Link
          href={`/plan/${roadmap.id}`}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line px-4 text-sm font-bold text-ink hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700"
        >
          ← 로드맵 편집으로
        </Link>
      </div>
      {/* 입학년도가 있으면 아래 요건 카드가 같은 숫자를 보여 주므로, 위 요약은 기본 정보가 없을 때만 둔다 (12/26 사용성 테스트: 전공 카드가 첫 화면 밖으로 밀림) */}
      {!profile && <ProgressBars total={summary.total} progress={evaluation.progress} />}
      {rulesMissing ? (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          아직 학교 데이터가 없어요. 데이터가 들어오면 졸업요건과 이수구분별 학점을 보여 줘요.
        </p>
      ) : (
        <>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-xl font-extrabold text-ink"><span aria-hidden="true" className="h-5 w-1 bg-brand" />졸업요건</h2>
            {!profile ? (
              <div>
                <p>입학년도를 알려 주면 내 졸업요건을 보여 줘요</p>
                <Link
                  href={`/me?next=${encodeURIComponent(`/plan/${roadmapId}/check`)}`}
                  className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700"
                >
                  기본 정보 입력하기
                </Link>
              </div>
            ) : chosen.length === 0 ? (
              <p>내 입학년도의 졸업요건 데이터가 아직 없어요</p>
            ) : (
              <>
                {judgement.ready && judgement.notes.map((note) => (
                  <p key={note} className="mb-3 break-words rounded-md bg-slate-50 p-3">{note}</p>
                ))}
                {riskMessage && (
                  <p className="mb-3 rounded-md bg-amber-50 p-3">{riskMessage}</p>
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
                      found={judgementFor(judgement, row.rule_id)}
                      summary={summary}
                      roadmap={roadmap}
                      courses={courses}
                      shortage={judgementFor(judgement, row.rule_id) ? shortageText(row, judgementFor(judgement, row.rule_id)!) : null}
                      fillRows={judgementFor(judgement, row.rule_id) ? fillCourseRows(row, judgementFor(judgement, row.rule_id)!, roadmap, courses) : []}
                      terms={terms}
                      targetTerm={targetTerm}
                      onTargetTerm={(term) => setTargetTerm(term as TermKey)}
                      onAdd={(course) => void addCourse(course, row.rule_id)}
                      duplicateMessage={duplicateMessages[row.rule_id] || null}
                      errorMessage={cardErrors[row.rule_id] || null}
                      roadmapHref={`/plan/${roadmap.id}`}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
          <MicroDegreeProgressList rows={microRows} />
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-xl font-extrabold text-ink"><span aria-hidden="true" className="h-5 w-1 bg-brand" />이수구분별 학점</h2>
            <div className="grid gap-4 md:grid-cols-2">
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
              <p className="rounded-md bg-brand-soft px-4 py-3 font-bold text-ink">
                총 학점 완료 {summary.total.completed}학점 · 계획 포함 {summary.total.withPlanned}학점
              </p>
              {notices.shared.length > 0 && (
                <div className="rounded-md border border-line bg-white px-4 py-3">
                  <p>
                    {notices.sharedMessage}
                  </p>
                  <details className="mt-1">
                    <summary className="min-h-11 cursor-pointer content-center font-bold text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">공통 과목 {notices.shared.length}개 보기</summary>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {notices.shared.map((name, index) => <li key={`${name}-${index}`} className="min-w-0 break-words rounded-sm bg-page px-2 py-1 text-xs text-ink">{name}</li>)}
                    </ul>
                  </details>
                </div>
              )}
              {notices.needsCheck.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
                  <p className="font-bold">내 1·2트랙 교육과정에 없는 과목 {notices.needsCheck.length}개 — 확인 필요</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                      {notices.needsCheck.map((name, index) => <li key={`${name}-${index}`} className="min-w-0 break-words rounded-sm bg-white px-2 py-1 text-xs text-ink">{name}</li>)}
                    </ul>
                </div>
              )}
              {notices.dataIssues.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
                  <p className="font-bold">학교 데이터 확인 필요</p>
                  <ul className="mt-1 list-disc pl-5">
                    {notices.dataIssues.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </>
      )}
      {saveError && (
        <p role="alert" className="fixed inset-x-3 bottom-4 z-20 mx-auto max-w-xl rounded-md bg-red-700 px-4 py-3 text-sm text-white shadow-lg">
          {saveError}
        </p>
      )}
      {undo && <div role="status" className="fixed inset-x-3 bottom-4 z-20 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-md bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"><span className="min-w-0 break-words">{undo.message}</span><button type="button" onClick={() => void restore()} className="min-h-11 shrink-0 rounded border border-white/50 px-3 focus-visible:outline-2 focus-visible:outline-offset-2">되돌리기</button></div>}
    </div>
  );
}
