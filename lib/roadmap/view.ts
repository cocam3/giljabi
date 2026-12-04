import type { Track } from "@/lib/data/schemas";
import type { Roadmap, RoadmapItem } from "./schema";
import { TERM_ORDER, isSeasonalTerm, type TermKey, type TermStatus } from "./terms";

export type NewRoadmapInput = {
  name: string;
  track1Id: string;
  track2Id: string | null;
  career: string;
};

export type NewRoadmapErrors = Partial<Record<keyof NewRoadmapInput, string>>;

export type DropOver = { kind: "item"; itemId: string } | { kind: "term"; term: TermKey };

export function dropTarget(roadmap: Roadmap, activeId: string, over: DropOver | null): { toTerm: TermKey; toIndex: number } | null {
  const active = roadmap.items.find((item) => item.id === activeId);
  if (!active || !over) return null;

  let toTerm: TermKey;
  let toIndex: number;
  if (over.kind === "item") {
    const target = roadmap.items.find((item) => item.id === over.itemId);
    if (!target || target.id === activeId) return null;
    const targetItems = roadmap.items.filter((item) => item.term === target.term);
    const targetIndex = targetItems.findIndex((item) => item.id === target.id);
    toTerm = target.term;
    toIndex = targetIndex;
  } else {
    if (over.term === active.term) return null;
    toTerm = over.term;
    toIndex = roadmap.items.filter((item) => item.term === toTerm).length;
  }

  const activeIndex = roadmap.items.filter((item) => item.term === active.term).findIndex((item) => item.id === activeId);
  if (toTerm === active.term && toIndex === activeIndex) return null;
  return { toTerm, toIndex };
}

export function newItemDropTarget(roadmap: Roadmap, over: DropOver | null): { toTerm: TermKey; toIndex: number } | null {
  if (!over) return null;
  if (over.kind === "item") {
    const target = roadmap.items.find((item) => item.id === over.itemId);
    if (!target) return null;
    const termItems = roadmap.items.filter((item) => item.term === target.term);
    return { toTerm: target.term, toIndex: termItems.findIndex((item) => item.id === target.id) };
  }
  return { toTerm: over.term, toIndex: roadmap.items.filter((item) => item.term === over.term).length };
}

export function validateNewRoadmapInput(
  input: NewRoadmapInput,
  tracks: Track[],
): { ok: true } | { ok: false; errors: NewRoadmapErrors } {
  const errors: NewRoadmapErrors = {};
  const name = input.name.trim();
  const career = input.career.trim();
  const track1 = tracks.find((track) => track.track_id === input.track1Id);

  if (!name) errors.name = "로드맵 이름을 입력해 주세요.";
  else if (name.length > 40) errors.name = "이름은 40자까지 입력할 수 있어요.";
  if (!track1) errors.track1Id = "운영 중인 트랙을 골라 주세요.";
  else if (track1.status !== "운영") errors.track1Id = "운영 중인 트랙만 고를 수 있어요.";
  if (input.track2Id !== null) {
    const track2 = tracks.find((track) => track.track_id === input.track2Id);
    if (!track2 || track2.status !== "운영") errors.track2Id = "운영 중인 트랙을 골라 주세요.";
    else if (track2.track_id === input.track1Id) errors.track2Id = "1트랙과 다른 트랙을 골라 주세요.";
  }
  if (career.length > 100) errors.career = "희망 진로는 100자까지 입력할 수 있어요.";
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
}

export function visibleTerms(showSeasonal: boolean): TermKey[] {
  return TERM_ORDER.filter((term) => showSeasonal || !isSeasonalTerm(term));
}

export function visibleTermsWithItems(showSeasonal: boolean, roadmap: Roadmap): TermKey[] {
  return TERM_ORDER.filter((term) => showSeasonal || !isSeasonalTerm(term) || roadmap.items.some((item) => item.term === term));
}

export function termLabel(term: TermKey): string {
  const [year, semester] = term.split("-");
  if (semester === "S") return `${year}학년 여름학기`;
  if (semester === "W") return `${year}학년 겨울학기`;
  return `${year}학년 ${semester}학기`;
}

export function canToggleCompleted(item: RoadmapItem, status: TermStatus | null): boolean {
  return status === "past" || status === "current" || (status === "future" && item.completed);
}

export type SaveState = "saved" | "saving" | "failed";
// 저장되는 곳. 로그인하지 않으면 이 기기, 로그인하면 계정이다 (SCREENS 7장).
export type SavePlace = "device" | "account";

export function saveStatusLabel(state: SaveState, place: SavePlace): string {
  if (state === "saving") return "저장 중…";
  if (state === "failed") return "저장하지 못했어요";
  return place === "account" ? "계정에 저장됨" : "이 기기에 저장됨";
}
