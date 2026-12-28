import { TERM_GOAL_MAX, fiveYearEntrySchema, roadmapItemSchema, roadmapSchema, termGoalTextSchema, type FiveYearEntry, type Roadmap, type RoadmapItem, type RoadmapItemInput } from "./schema";
import type { TermKey } from "./terms";
import type { Course } from "@/lib/data/schemas";
import { summarizeCredits } from "@/lib/rules/credits";

export interface RoadmapOptions { now?: Date; id?: string }
export type AddItemResult =
  | { ok: true; roadmap: Roadmap }
  | { ok: false; reason: "duplicate"; existingTerm: TermKey };
export type SetTermGoalResult =
  | { ok: true; roadmap: Roadmap }
  | { ok: false; reason: "tooLong" | "lineBreak" | "control" };
export type SetCountsForResult =
  | { ok: true; roadmap: Roadmap }
  | { ok: false; reason: "notFound" | "notShared" };

const emptyPlan = () => Array.from({ length: 5 }, () => ({ chips: [], text: "" }));
const time = (now?: Date) => (now ?? new Date()).toISOString();
const validate = (roadmap: Roadmap): Roadmap => roadmapSchema.parse(roadmap);

export function createRoadmap(
  input: { name: string; track1Id: string; track2Id: string | null; career: string },
  opts: RoadmapOptions = {},
): Roadmap {
  const timestamp = time(opts.now);
  return validate({
    id: opts.id ?? crypto.randomUUID(), name: input.name, track1Id: input.track1Id,
    track2Id: input.track2Id, career: input.career, showSeasonal: false, items: [],
    fiveYearPlan: emptyPlan(), termGoals: {}, isPublic: false, createdAt: timestamp, updatedAt: timestamp,
  });
}

export function setTermGoal(roadmap: Roadmap, term: TermKey, text: string, opts?: RoadmapOptions): SetTermGoalResult {
  const normalized = text.trim();
  if (/[\r\n]/.test(normalized)) return { ok: false, reason: "lineBreak" };
  if (/\p{Cc}/u.test(normalized)) return { ok: false, reason: "control" };
  if ([...normalized].length > TERM_GOAL_MAX) return { ok: false, reason: "tooLong" };

  if (!normalized) {
    if (!(term in roadmap.termGoals)) return { ok: true, roadmap };
    const termGoals = { ...roadmap.termGoals };
    delete termGoals[term];
    return { ok: true, roadmap: validate({ ...roadmap, termGoals, updatedAt: time(opts?.now) }) };
  }
  if (roadmap.termGoals[term] === normalized) return { ok: true, roadmap };
  const termGoals = { ...roadmap.termGoals, [term]: termGoalTextSchema.parse(normalized) };
  return { ok: true, roadmap: validate({ ...roadmap, termGoals, updatedAt: time(opts?.now) }) };
}

export function addItem(roadmap: Roadmap, input: RoadmapItemInput, opts: RoadmapOptions = {}): AddItemResult {
  const item: RoadmapItem = roadmapItemSchema.parse(input);
  if (item.kind === "course") {
    const existing = roadmap.items.find((current) => current.kind === "course" && current.courseCode === item.courseCode);
    if (existing?.kind === "course") return { ok: false, reason: "duplicate", existingTerm: existing.term };
  }
  return { ok: true, roadmap: validate({ ...roadmap, items: [...roadmap.items, item], updatedAt: time(opts.now) }) };
}

export function moveItem(roadmap: Roadmap, itemId: string, toTerm: TermKey, toIndex: number, opts: RoadmapOptions = {}): Roadmap {
  const item = roadmap.items.find((entry) => entry.id === itemId);
  if (!item) return roadmap;
  const remaining = roadmap.items.filter((entry) => entry.id !== itemId);
  const destination = remaining.filter((entry) => entry.term === toTerm);
  const index = Math.max(0, Math.min(Number.isFinite(toIndex) ? Math.trunc(toIndex) : destination.length, destination.length));
  const moved = { ...item, term: toTerm } as RoadmapItem;
  const insertAt = index < destination.length
    ? remaining.findIndex((entry) => entry.id === destination[index].id)
    : destination.length > 0
      ? remaining.findIndex((entry) => entry.id === destination[destination.length - 1].id) + 1
      : remaining.length;
  const items = [...remaining];
  items.splice(insertAt, 0, moved);
  return validate({ ...roadmap, items, updatedAt: time(opts.now) });
}

function updateItem(roadmap: Roadmap, itemId: string, updater: (item: RoadmapItem) => RoadmapItem, opts?: RoadmapOptions): Roadmap {
  if (!roadmap.items.some((item) => item.id === itemId)) return roadmap;
  return validate({ ...roadmap, items: roadmap.items.map((item) => item.id === itemId ? updater(item) : item), updatedAt: time(opts?.now) });
}

export function removeItem(roadmap: Roadmap, itemId: string, opts?: RoadmapOptions): Roadmap {
  if (!roadmap.items.some((item) => item.id === itemId)) return roadmap;
  return validate({ ...roadmap, items: roadmap.items.filter((item) => item.id !== itemId), updatedAt: time(opts?.now) });
}
export function setCompleted(roadmap: Roadmap, itemId: string, completed: boolean, opts?: RoadmapOptions): Roadmap {
  return updateItem(roadmap, itemId, (item) => ({ ...item, completed }), opts);
}
export function setCountsFor(
  roadmap: Roadmap, itemId: string, value: "track1" | "track2", courses: readonly Course[], opts: RoadmapOptions = {},
): SetCountsForResult {
  const item = roadmap.items.find((entry) => entry.id === itemId);
  if (!item) return { ok: false, reason: "notFound" };
  if (item.kind !== "course" || !summarizeCredits(roadmap, courses).sharedCourses.some((entry) => entry.itemId === itemId)) {
    return { ok: false, reason: "notShared" };
  }
  if ((item.countsFor ?? "track1") === value) return { ok: true, roadmap };
  // 현재 시각은 호출하는 쪽에서 주입한다. 같은 입력이면 같은 결과를 내며 기존 항목은 바꾸지 않는다.
  const next = validate({
    ...roadmap,
    items: roadmap.items.map((entry) => entry.id === itemId ? { ...item, countsFor: value } : entry),
    updatedAt: opts.now?.toISOString() ?? roadmap.updatedAt,
  });
  return { ok: true, roadmap: next };
}
export function updateItemMemo(roadmap: Roadmap, itemId: string, memo: string | undefined, opts?: RoadmapOptions): Roadmap {
  return updateItem(roadmap, itemId, (item) => ({ ...item, memo }), opts);
}
export function updateRoadmapInfo(roadmap: Roadmap, patch: Partial<Pick<Roadmap, "name" | "track1Id" | "track2Id" | "career" | "showSeasonal">>, opts?: RoadmapOptions): Roadmap {
  return validate({ ...roadmap, ...patch, updatedAt: time(opts?.now) });
}
export function updateFiveYearPlan(roadmap: Roadmap, yearIndex: number, entry: FiveYearEntry, opts?: RoadmapOptions): Roadmap {
  if (!Number.isInteger(yearIndex) || yearIndex < 0 || yearIndex > 4) throw new RangeError("5년 계획 위치는 0~4여야 합니다");
  const validatedEntry = fiveYearEntrySchema.parse(entry);
  return validate({ ...roadmap, fiveYearPlan: roadmap.fiveYearPlan.map((current, index) => index === yearIndex ? validatedEntry : current), updatedAt: time(opts?.now) });
}
export function itemsInTerm(roadmap: Roadmap, term: TermKey): RoadmapItem[] {
  return roadmap.items.filter((item) => item.term === term);
}
