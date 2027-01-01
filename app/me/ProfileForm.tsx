"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAccountStatus } from "@/components/account/useAccountStatus";
import { nextAfterProfile, parseProfileForm, parseProfileReturnPath, profileToForm, type ProfileFormField, type ProfileFormInput } from "@/lib/roadmap/profileForm";
import { RoadmapStorageError, type LocalRoadmapRepository } from "@/lib/roadmap";

export default function ProfileForm({ repository }: { repository: LocalRoadmapRepository }) {
  const { status } = useAccountStatus();
  const savedMessage = status === "loggedIn" ? "계정에 저장했어요" : "이 기기에 저장했어요";
  const [values, setValues] = useState<ProfileFormInput>({ admissionYear: "", dayNight: "", currentYear: "", currentSemester: "" });
  const [errors, setErrors] = useState<Partial<Record<ProfileFormField, string>>>({});
  const [message, setMessage] = useState("");
  const [returnPath, setReturnPath] = useState<string | null>(null);
  const [roadmapIds, setRoadmapIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const admissionYearRef = useRef<HTMLInputElement>(null);
  const dayNightRef = useRef<HTMLInputElement>(null);
  const currentYearRef = useRef<HTMLInputElement>(null);
  const currentSemesterRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([repository.getProfile(), repository.listRoadmaps()]).then(([profile, roadmaps]) => {
      if (active) {
        setValues(profileToForm(profile));
        setRoadmapIds(roadmaps.map((roadmap) => roadmap.id));
        setLoaded(true);
      }
    });
    return () => { active = false; };
  }, [repository]);

  function update(field: ProfileFormField, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setMessage("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const result = parseProfileForm(values, new Date().getFullYear());
    if (!result.ok) {
      setErrors(result.errors);
      const firstInvalid = (Object.keys(result.errors) as ProfileFormField[])[0];
      const refs = { admissionYear: admissionYearRef, dayNight: dayNightRef, currentYear: currentYearRef, currentSemester: currentSemesterRef };
      refs[firstInvalid]?.current?.focus();
      return;
    }
    setErrors({});
    try {
      await repository.saveProfile(result.profile);
      // 저장 이벤트에서만 브라우저 URL을 읽어 사전 렌더링에 영향을 주지 않는다.
      setReturnPath(parseProfileReturnPath(new URLSearchParams(window.location.search).get("next")));
      setMessage(savedMessage);
    } catch (error) {
      setMessage(error instanceof RoadmapStorageError ? error.message : "정보를 저장하지 못했어요.");
    }
  }

  const next = returnPath
    ? { href: returnPath, label: returnPath.endsWith("/check") ? "졸업요건 판정으로 돌아가기" : "로드맵으로 돌아가기" }
    : nextAfterProfile(roadmapIds);
  const loadReport = repository.getLoadReport();
  return (
    <section aria-labelledby="profile-heading" className="rounded-md border border-line border-t-2 border-t-brand p-5 sm:p-6">
      <h2 id="profile-heading" className="flex items-center gap-2 text-xl font-extrabold text-ink"><span aria-hidden="true" className="h-5 w-1 bg-brand" />학기 정보</h2>
      {(loadReport.recovered || loadReport.storageUnavailable) && (
        <p className="mt-2 text-sm text-amber-800">
          {loadReport.recovered && "저장된 정보 일부를 읽지 못했어요"}
          {loadReport.recovered && loadReport.storageUnavailable && " · "}
          {loadReport.storageUnavailable && "이 브라우저에서는 저장되지 않아요. 창을 닫으면 사라져요"}
        </p>
      )}
      {!loaded && <p className="mt-4 text-sm text-slate-600">불러오는 중…</p>}
      {loaded && <>
      <form className="mt-5 space-y-6" onSubmit={save} noValidate>
        <div>
          <label htmlFor="admissionYear" className="block text-sm font-medium">입학년도</label>
          <input ref={admissionYearRef} id="admissionYear" inputMode="numeric" maxLength={4} value={values.admissionYear} onChange={(event) => update("admissionYear", event.target.value)} aria-invalid={Boolean(errors.admissionYear)} aria-describedby={errors.admissionYear ? "admissionYear-error" : undefined} className="mt-2 min-h-12 w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 text-base" />
          {errors.admissionYear && <p id="admissionYear-error" className="mt-1 text-sm text-red-700">{errors.admissionYear}</p>}
        </div>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">주간·야간</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {["주간", "야간"].map((option, index) => <label key={option} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4"><input ref={index === 0 ? dayNightRef : undefined} type="radio" name="dayNight" value={option} checked={values.dayNight === option} onChange={(event) => update("dayNight", event.target.value)} />{option}</label>)}
          </div>
          {errors.dayNight && <p className="mt-1 text-sm text-red-700">{errors.dayNight}</p>}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">지금 학년</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[1, 2, 3, 4].map((year, index) => <label key={year} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3"><input ref={index === 0 ? currentYearRef : undefined} type="radio" name="currentYear" value={year} checked={values.currentYear === String(year)} onChange={(event) => update("currentYear", event.target.value)} />{year}학년</label>)}
          </div>
          {errors.currentYear && <p className="mt-1 text-sm text-red-700">{errors.currentYear}</p>}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">지금 학기</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {[1, 2].map((semester, index) => <label key={semester} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4"><input ref={index === 0 ? currentSemesterRef : undefined} type="radio" name="currentSemester" value={semester} checked={values.currentSemester === String(semester)} onChange={(event) => update("currentSemester", event.target.value)} />{semester}학기</label>)}
          </div>
          {errors.currentSemester && <p className="mt-1 text-sm text-red-700">{errors.currentSemester}</p>}
        </fieldset>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="min-h-12 rounded-md bg-hsu-800 px-6 font-semibold text-white hover:bg-hsu-900">저장</button>
          {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
        </div>
        {message === savedMessage && <p className="text-sm"><span>다음: </span><Link href={next.href} className="font-medium text-hsu-800 underline underline-offset-4">{next.label}</Link></p>}
        <p className="text-xs text-slate-500">학번·이름·연락처는 받지 않아요.</p>
      </form>
      </>}
    </section>
  );
}
