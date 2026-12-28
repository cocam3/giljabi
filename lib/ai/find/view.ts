import type { NewRoadmapInput } from "@/lib/roadmap/view";
import { failedMessage, type FindResponse } from "./schemas";

export type FindResultContext = { tab: "job" | "posting"; jobTitle: string };

function truncateText(text: string, maxLength: number): string {
  let result = "";
  // 저장소의 UTF-16 길이 제한을 지키면서 조합 이모지도 통째로 남긴다.
  for (const { segment } of new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)) {
    if (result.length + segment.length > maxLength) break;
    result += segment;
  }
  return result;
}

export function roadmapInputFromRecommendation(
  recommendation: FindResponse["recommendations"][number],
  jobTitle: string | null,
): NewRoadmapInput {
  const suffix = " 로드맵";
  const trackName = recommendation.track_name.trim();
  const name = trackName.length + suffix.length <= 40
    ? `${trackName}${suffix}`
    : `${truncateText(trackName, 40 - suffix.length - 1)}…${suffix}`;
  return {
    name,
    track1Id: recommendation.track_id,
    track2Id: null,
    career: truncateText(jobTitle?.trim() ?? "", 100),
  };
}

export function roadmapInputFromRecommendations(
  recommendations: FindResponse["recommendations"],
  jobTitle: string | null,
): NewRoadmapInput | null {
  if (recommendations.length < 2) return null;
  const [first, second] = recommendations;
  const suffix = " 로드맵";
  const separator = " + ";
  const firstName = first.track_name.trim();
  const secondName = second.track_name.trim();
  const budget = 40 - suffix.length - separator.length;
  const shorten = (text: string, limit: number) => text.length <= limit ? text : `${truncateText(text, limit - 1)}…`;
  const firstBudget = Math.max(Math.floor(budget / 2), budget - secondName.length);
  const secondBudget = budget - Math.min(firstName.length, firstBudget);
  return {
    name: `${shorten(firstName, firstBudget)}${separator}${shorten(secondName, secondBudget)}${suffix}`,
    track1Id: first.track_id,
    track2Id: second.track_id,
    career: truncateText(jobTitle?.trim() ?? "", 100),
  };
}

export function formatCategory(category: string): string {
  const labels: Record<string, string> = { 전기: "전공기초", 전필: "전공필수", 전선: "전공선택" };
  return Object.hasOwn(labels, category) ? labels[category] : category;
}

export function formatSemester(year: number, semester: number): string {
  return `${year}학년 ${semester}학기`;
}

export function postingLength(text: string) {
  const length = Array.from(text).length;
  return { label: `${length.toLocaleString("ko-KR")} / 5,000자`, overLimit: length > 5000 };
}

export function isLinkableSource(source: string): boolean {
  if (!source.startsWith("https:")) return false;
  try { return new URL(source).protocol === "https:"; }
  catch { return false; }
}

export function findErrorMessage(status?: number, body?: unknown): string {
  if (status === undefined) return "연결이 끊겼어요. 다시 시도해 주세요";
  if ([400, 413, 429, 503].includes(status) && typeof body === "object" && body !== null
    && "error" in body && typeof body.error === "string" && body.error.trim()) return body.error;
  return status === 503 ? "AI 기능이 아직 준비되지 않았어요" : failedMessage;
}
