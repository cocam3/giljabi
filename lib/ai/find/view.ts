import { failedMessage } from "./schemas";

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
  if ([400, 413, 503].includes(status) && typeof body === "object" && body !== null
    && "error" in body && typeof body.error === "string" && body.error.trim()) return body.error;
  return status === 503 ? "AI 기능이 아직 준비되지 않았어요" : failedMessage;
}
