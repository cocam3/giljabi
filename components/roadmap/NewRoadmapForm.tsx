"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Track } from "@/lib/data/schemas";
import { createRoadmap, validateNewRoadmapInput } from "@/lib/roadmap";
import { useRoadmapRepository } from "./useRoadmapRepository";

export default function NewRoadmapForm({ tracks, rulesMissing }: { tracks: Track[]; rulesMissing: boolean }) {
  const router = useRouter();
  const repository = useRoadmapRepository();
  const [name, setName] = useState("");
  const [track1Id, setTrack1Id] = useState("");
  const [track2Id, setTrack2Id] = useState("");
  const [career, setCareer] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  if (tracks.length === 0) return rulesMissing ? null : <p className="rounded-md bg-slate-50 p-4 text-sm">트랙 데이터가 아직 없어요. 데이터가 들어오면 새 로드맵을 만들 수 있어요.</p>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { name, track1Id, track2Id: track2Id || null, career };
    const validation = validateNewRoadmapInput(input, tracks);
    if (!validation.ok) { setErrors(validation.errors); return; }
    if (!repository) return;
    setErrors({}); setSaveError(""); setSaving(true);
    try {
      const roadmap = createRoadmap({ ...input, name: name.trim(), career: career.trim() });
      await repository.saveRoadmap(roadmap);
      router.push(`/plan/${roadmap.id}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "로드맵을 저장하지 못했어요.");
      setSaving(false);
    }
  }

  const activeTracks = tracks.filter((track) => track.status === "운영");
  return (
    <form onSubmit={submit} className="grid gap-4 rounded-md border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">새 로드맵</h2>
      <label className="grid gap-1 text-sm font-medium">로드맵 이름
        <input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} placeholder="예: 백엔드 개발자 계획" className="rounded-md border px-3 py-2" />
        <span className="text-xs font-normal text-slate-600">내 이름이 아니라 이 계획에 붙이는 제목이에요</span>
        {errors.name && <span className="text-red-700">{errors.name}</span>}
      </label>
      <label className="grid gap-1 text-sm font-medium">1트랙
        <select required value={track1Id} onChange={(event) => setTrack1Id(event.target.value)} className="rounded-md border px-3 py-2">
          <option value="">트랙을 골라 주세요</option>
          {activeTracks.map((track) => <option key={track.track_id} value={track.track_id}>{track.name} · {track.day_night}</option>)}
        </select>
        {errors.track1Id && <span className="text-red-700">{errors.track1Id}</span>}
      </label>
      <label className="grid gap-1 text-sm font-medium">2트랙 (선택)
        <select value={track2Id} onChange={(event) => setTrack2Id(event.target.value)} className="rounded-md border px-3 py-2">
          <option value="">아직 미정</option>
          {activeTracks.filter((track) => track.track_id !== track1Id).map((track) => <option key={track.track_id} value={track.track_id}>{track.name} · {track.day_night}</option>)}
        </select>
        {errors.track2Id && <span className="text-red-700">{errors.track2Id}</span>}
      </label>
      <label className="grid gap-1 text-sm font-medium">희망 진로 (선택)
        <input value={career} maxLength={100} onChange={(event) => setCareer(event.target.value)} className="rounded-md border px-3 py-2" />
        {errors.career && <span className="text-red-700">{errors.career}</span>}
      </label>
      {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
      <button disabled={!repository || saving} className="rounded-md bg-hsu-800 px-4 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700 disabled:opacity-50">{saving ? "저장 중…" : "로드맵 만들기"}</button>
    </form>
  );
}
