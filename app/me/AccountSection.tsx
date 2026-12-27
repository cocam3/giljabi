"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAccountStatus } from "@/components/account/useAccountStatus";
import { useLocalRoadmapRepository, useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import { ACCOUNT_UNAVAILABLE_MESSAGE, accountErrorMessage, countUploadRoadmaps, planUpload, uploadErrorMessage } from "@/lib/db/accountView";
import type { Roadmap } from "@/lib/roadmap";
import { isDemoRoadmapId } from "@/components/roadmap/demoRoadmap";

// 예시 로드맵(T-048)은 이 기기에만 두고 계정에 올리지 않는다.
const withoutDemo = (roadmaps: Roadmap[]) => roadmaps.filter((roadmap) => !isDemoRoadmapId(roadmap.id));

export default function AccountSection({ dataVersion, onChanged }: { dataVersion: number; onChanged: () => void }) {
  const account = useAccountStatus();
  const repository = useRoadmapRepository();
  const local = useLocalRoadmapRepository();
  const [uploadCount, setUploadCount] = useState(0);
  const [accountCount, setAccountCount] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // 부분 성공 후 재시도할 때 옛 ID에 새 UUID를 중복 발급하지 않는다.
  const pendingUpload = useRef<Roadmap[] | null>(null);

  useEffect(() => {
    if (!local || !repository || account.status !== "loggedIn") return;
    let active = true;
    void Promise.all([local.listRoadmaps(), repository.listRoadmaps()]).then(([localRoadmaps, accountRoadmaps]) => {
      if (active) setUploadCount(countUploadRoadmaps(pendingUpload.current ?? withoutDemo(localRoadmaps), accountRoadmaps));
    }).catch((cause) => { if (active) setError(accountErrorMessage(cause, "올릴 로드맵을 확인하지 못했어요.")); });
    return () => { active = false; };
  }, [local, repository, account.status, dataVersion]);

  async function upload() {
    if (!repository || !local || account.status !== "loggedIn" || busy) return;
    setBusy(true); setError(""); setMessage("");
    let uploaded = 0;
    try {
      const [localRoadmaps, accountRoadmaps, profile, accountProfile, checks, accountChecks] = await Promise.all([
        local.listRoadmaps(), repository.listRoadmaps(), local.getProfile(), repository.getProfile(),
        local.getNonCreditChecks(), repository.getNonCreditChecks(),
      ]);
      const plan = planUpload(pendingUpload.current ?? withoutDemo(localRoadmaps), accountRoadmaps);
      pendingUpload.current = plan.toUpload;
      for (const roadmap of plan.toUpload) {
        await repository.saveRoadmap(roadmap); uploaded += 1;
        setUploadCount(plan.toUpload.length - uploaded);
      }
      if (!accountProfile && profile) await repository.saveProfile(profile);
      for (const [key, done] of Object.entries(checks)) {
        if (!Object.hasOwn(accountChecks, key)) await repository.setNonCreditCheck(key, done);
      }
      pendingUpload.current = null;
      setDismissed(true);
      setMessage(`${uploaded}개를 올렸어요. 이 기기의 로드맵은 그대로 있어요. 이미 계정에 있는 ${plan.skipped}개는 건너뛰었어요.`);
      onChanged();
    } catch (cause) {
      setError(uploadErrorMessage(cause, uploaded));
    } finally { setBusy(false); }
  }

  async function openConfirmation() {
    if (!repository || busy) return;
    setBusy(true); setError("");
    try { setAccountCount((await repository.listRoadmaps()).length); setConfirming(true); }
    catch (cause) { setError(accountErrorMessage(cause, "계정의 로드맵 수를 확인하지 못했어요. 다시 시도해 주세요.")); }
    finally { setBusy(false); }
  }

  async function clearAccount() {
    if (!repository || account.status !== "loggedIn" || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await repository.clearAll();
      setConfirming(false); setDismissed(false); pendingUpload.current = null;
      setMessage("계정 데이터를 모두 지웠어요. 로그인 계정과 이 기기의 정보는 그대로 있어요.");
      onChanged();
    } catch { setError("계정 데이터를 모두 지우지 못했어요. 다시 시도해 주세요."); }
    finally { setBusy(false); }
  }

  const buttonClass = "min-h-12 rounded-lg border px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700 disabled:opacity-50";
  return <section aria-labelledby="account-heading" aria-busy={busy} className="grid min-w-0 gap-4 rounded-md border border-line bg-page p-5 sm:p-6">
    <h2 id="account-heading" className="flex items-center gap-2 text-xl font-extrabold text-ink"><span aria-hidden="true" className="h-5 w-1 bg-brand" />로그인과 저장</h2>
    {account.status === "loading" && <p role="status">로그인 상태를 확인하는 중…</p>}
    {account.status === "unavailable" && <div className="grid gap-3 text-sm text-amber-900">
      <p>{ACCOUNT_UNAVAILABLE_MESSAGE}</p>
      {account.unavailableReason !== "notConfigured" && <button disabled={busy} onClick={() => void account.retry()} className={`${buttonClass} w-fit`}>다시 시도</button>}
    </div>}
    {account.status === "loggedOut" && <div className="flex flex-wrap items-center gap-3">
      <a href="/api/auth/login?next=/me" className={`${buttonClass} bg-hsu-800 text-white`}>구글로 로그인</a>
      {account.devMode && <span className="text-sm text-slate-600">개발용 가짜 로그인</span>}
      <p className="w-full text-sm text-slate-600">로그인하지 않으면 이 기기에 저장돼요.</p>
    </div>}
    {account.status === "loggedIn" && <>
      <div className="flex flex-wrap items-center gap-3"><p>로그인되어 있어요</p>
        <form action="/api/auth/logout" method="post"><button disabled={busy} className={buttonClass}>로그아웃</button></form>
      </div>
      <p className="text-sm text-slate-600">기본 정보와 로드맵은 계정에 저장돼요.</p>
      {uploadCount > 0 && !dismissed && <div className="grid gap-3 rounded-lg bg-hsu-50 p-4">
        <p>이 기기의 로드맵 {uploadCount}개를 계정에 올릴까요?</p>
        <p className="text-sm text-slate-600">같은 ID의 로드맵과 계정에 있는 기본 정보·비학점 체크는 덮어쓰지 않아요.</p>
        <div className="flex flex-wrap gap-2"><button disabled={busy || !repository} onClick={() => void upload()} className={`${buttonClass} bg-hsu-800 text-white`}>{busy ? "처리 중…" : "올리기"}</button><button disabled={busy} onClick={() => setDismissed(true)} className={buttonClass}>나중에</button></div>
      </div>}
      <Link href="/plan" className="w-fit font-medium text-hsu-800 underline underline-offset-4">내 로드맵 보기</Link>
      <button disabled={busy || !repository} onClick={() => void openConfirmation()} className={`${buttonClass} w-fit border-red-300 text-red-800`}>내 계정 데이터 모두 지우기</button>
      {confirming && <div className="grid gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-950">계정에 저장된 기본 정보·로드맵 {accountCount}개·5년 계획·비학점 체크가 지워져요. 로그인 계정은 남아요.</p>
        <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => void clearAccount()} className={`${buttonClass} bg-red-700 text-white`}>계정 데이터 지우기</button><button disabled={busy} onClick={() => setConfirming(false)} className={buttonClass}>취소</button></div>
      </div>}
    </>}
    {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
