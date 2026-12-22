"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import type { Track } from "@/lib/data/schemas";
import { publicRoadmapListSchema, type PublicRoadmapList as ListData } from "@/lib/db/publicRoadmaps";
import { buttonClass, fieldClass, unavailableMessage } from "./styles";

const types = [{ value: "", label: "전체" }, { value: "student", label: "학생 공개" }, { value: "example", label: "추천 조합 예시" }];

export default function PublicRoadmapResults({ query, tracks, notices, navigationFocusRef }: { query: string; tracks: Track[]; notices: string[]; navigationFocusRef: RefObject<string | null> }) {
  const router = useRouter();
  const filters = new URLSearchParams(query);
  const selectedType = filters.get("type") ?? "";
  const [data, setData] = useState<ListData | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const resultRef = useRef<HTMLParagraphElement>(null);
  const focusAfterLoad = useRef(false);
  const activeTracks = tracks.filter((track) => track.status === "운영");
  const trackName = (id: string | null) => id ? tracks.find((track) => track.track_id === id)?.name ?? `${id} · 트랙 데이터 없음` : "아직 미정";

  const load = useCallback(async (nextOffset: number, signal: AbortSignal) => {
    if (busy.current || signal.aborted) return;
    busy.current = true;
    setLoading(true); setError("");
    try {
      const search = new URLSearchParams(query);
      search.set("offset", String(nextOffset));
      const response = await fetch(`/api/roadmaps?${search}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error(response.status === 503 ? unavailableMessage : response.status === 400 ? "검색 조건을 확인해 주세요." : "로드맵을 불러오지 못했어요.");
      const parsed = publicRoadmapListSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("로드맵 정보를 읽지 못했어요.");
      if (signal.aborted) return;
      const page = parsed.data;
      setData((previous) => {
        const rows = nextOffset === 0 ? [] : previous?.roadmaps ?? [];
        const unique = new Map(rows.map((row) => [row.id, row]));
        for (const row of page.roadmaps) unique.set(row.id, row);
        return { roadmaps: [...unique.values()], total: page.total };
      });
      setOffset(nextOffset + page.roadmaps.length);
      setHasMore(page.roadmaps.length > 0 && nextOffset + page.roadmaps.length < page.total && nextOffset + page.roadmaps.length <= 10000);
    } catch (cause) {
      // 조건 변경·화면 이동으로 취소한 응답은 결과나 오류를 덮지 않는다.
      if (!signal.aborted) setError(cause instanceof Error && [unavailableMessage, "검색 조건을 확인해 주세요.", "로드맵 정보를 읽지 못했어요."].includes(cause.message) ? cause.message : "로드맵을 불러오지 못했어요.");
    } finally {
      if (!signal.aborted) {
        busy.current = false; setLoading(false);
        if (focusAfterLoad.current) { resultRef.current?.focus(); focusAfterLoad.current = false; }
      }
    }
  }, [query]);

  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    const focusId = navigationFocusRef.current;
    if (focusId) { (document.getElementById(focusId) ?? resultRef.current)?.focus(); navigationFocusRef.current = null; }
    queueMicrotask(() => { void load(0, request.signal); });
    return () => { request.abort(); busy.current = false; };
  }, [load, navigationFocusRef]);

  function navigate(search: URLSearchParams) {
    navigationFocusRef.current = document.activeElement?.id || "public-list-status";
    controller.current?.abort();
    router.push(`/roadmaps${search.size ? `?${search}` : ""}`, { scroll: false });
  }

  function collectFilters(formElement: HTMLFormElement, type: string) {
    const form = new FormData(formElement);
    const search = new URLSearchParams();
    for (const key of ["trackA", "trackB", "career"]) {
      const value = String(form.get(key) ?? "").trim();
      if (value) search.set(key, value);
    }
    if (type) search.set("type", type);
    return search;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const search = collectFilters(event.currentTarget, selectedType);
    if (search.toString() === query) {
      if (controller.current && !busy.current) void load(0, controller.current.signal);
    } else navigate(search);
  }

  function retry() {
    if (!controller.current) return;
    focusAfterLoad.current = true;
    void load(data ? offset : 0, controller.current.signal);
  }

  return <div className="grid min-w-0 gap-5">
    {notices.map((notice) => <p key={notice} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{notice}</p>)}
    <p className="text-sm text-slate-600">작성자는 익명이에요. 많이 가져간 순으로 보여 드려요.</p>
    <div role="group" aria-label="로드맵 유형" className="flex flex-wrap gap-2">
      {types.map((type) => <button key={type.value} id={`public-type-${type.value || "all"}`} type="button" aria-pressed={selectedType === type.value}
        onClick={() => { if (!formRef.current) return; const search = collectFilters(formRef.current, type.value); if (search.toString() !== query) navigate(search); }}
        className={`${buttonClass} ${selectedType === type.value ? "border-emerald-800 bg-emerald-50 font-semibold text-emerald-950" : "bg-white"}`}>{type.label}</button>)}
    </div>
    <form ref={formRef} onSubmit={submit} className="grid min-w-0 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
      {(["trackA", "trackB"] as const).map((key, index) => <label key={key} className="grid min-w-0 gap-1 text-sm font-medium">트랙 {index + 1} (선택)
        <select id={`public-${key}`} name={key} defaultValue={filters.get(key) ?? ""} className={fieldClass}>
          <option value="">전체 트랙</option>
          {filters.get(key) && !activeTracks.some((track) => track.track_id === filters.get(key)) && <option value={filters.get(key) ?? ""}>{trackName(filters.get(key))}</option>}
          {activeTracks.map((track) => <option key={track.track_id} value={track.track_id}>{track.name} · {track.day_night}</option>)}
        </select>
      </label>)}
      <label className="grid min-w-0 gap-1 text-sm font-medium">희망 진로<input id="public-career" name="career" maxLength={100} defaultValue={filters.get("career") ?? ""} className={fieldClass} /></label>
      <button id="public-find" type="submit" className={`${buttonClass} bg-emerald-800 font-semibold text-white`}>찾기</button>
    </form>
    <p id="public-list-status" ref={resultRef} tabIndex={-1} aria-live="polite" aria-atomic="true" className="rounded text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-700">
      {loading ? "로드맵을 불러오는 중…" : data ? `전체 ${data.total}개 · ${data.roadmaps.length}개 표시` : "로드맵을 불러오지 못했어요."}
    </p>
    {error && <div className="grid gap-3 rounded-lg bg-red-50 p-4"><p role="alert" className="text-sm text-red-800">{error}</p><button type="button" disabled={loading} onClick={retry} className={`${buttonClass} justify-self-start bg-white`}>다시 시도</button></div>}
    {data?.roadmaps.length === 0 && !loading && !error && <div className="grid justify-items-center gap-3 rounded-xl border border-dashed p-6 text-center">
      <p>조건에 맞는 로드맵이 아직 없어요</p><button type="button" onClick={() => { if (query) navigate(new URLSearchParams()); else retry(); }} className={buttonClass}>조건 지우기</button>
    </div>}
    {!!data?.roadmaps.length && <table className="block w-full min-w-0 text-left text-sm md:table md:table-fixed" aria-busy={loading}>
      <caption className="sr-only">공개 로드맵 목록</caption>
      <thead className="sr-only md:not-sr-only md:table-header-group"><tr>{["유형", "희망 진로", "1트랙", "2트랙", "학기 수", "가져간 수"].map((label) => <th key={label} scope="col" className="border-b border-slate-200 px-3 py-3">{label}</th>)}</tr></thead>
      <tbody className="grid min-w-0 gap-3 md:table-row-group">
        {data.roadmaps.map((row) => <tr key={row.id} className="grid min-w-0 gap-1 rounded-xl border border-slate-200 p-3 [overflow-wrap:anywhere] md:table-row md:rounded-none md:border-0 md:p-0">
          <td className="min-w-0 md:border-b md:border-slate-200 md:px-3 md:py-3"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold md:hidden">유형</span><span>{row.isExample ? "추천 조합 예시" : "학생 공개"}</span>{row.isExample && <span className="rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-950">예시 데이터</span>}</div></td>
          <td className="min-w-0 md:border-b md:border-slate-200 md:px-3 md:py-3"><span className="mr-2 font-semibold md:hidden">희망 진로</span><Link href={`/roadmaps/${encodeURIComponent(row.id)}`} className="inline-flex min-h-11 items-center rounded font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">{row.career || "희망 진로 미정"}<span className="sr-only"> · 로드맵 보기</span></Link></td>
          {[trackName(row.track1Id), trackName(row.track2Id), `${row.termCount}학기`, `${row.importCount}회`].map((value, index) => <td key={index} className="min-w-0 md:border-b md:border-slate-200 md:px-3 md:py-3"><span className="mr-2 font-semibold md:hidden">{["1트랙", "2트랙", "학기 수", "가져간 수"][index]}</span>{value}</td>)}
        </tr>)}
      </tbody>
    </table>}
    {hasMore && !error && <button type="button" disabled={loading} onClick={() => { if (controller.current) { focusAfterLoad.current = true; void load(offset, controller.current.signal); } }} className={`${buttonClass} justify-self-center`}>더 보기</button>}
  </div>;
}
