import type { Course, MicroDegree } from "@/lib/data/schemas";
import type { Roadmap, RoadmapItemInput } from "./schema";
import { chipSchema, type Chip } from "./schema";
import { addItem, moveItem, type AddItemResult } from "./ops";
import { TERM_ORDER, type TermKey } from "./terms";

export const FIVE_YEAR_CHIPS: readonly Chip[] = chipSchema.options;
export const FIVE_YEAR_TEXT_MAX = 500;

export type NewItemDragData =
  | { kind: "new"; source: "course"; row: CoursePanelRow; displayName: string }
  | { kind: "new"; source: "microDegree"; name: string; mdId: string; displayName: string };

export function addItemAt(roadmap: Roadmap, input: RoadmapItemInput, toIndex: number): AddItemResult {
  const result = addItem(roadmap, input);
  if (!result.ok) return result;
  const existingCount = roadmap.items.filter((item) => item.term === input.term).length;
  if (toIndex >= existingCount) return result;
  return { ok: true, roadmap: moveItem(result.roadmap, input.id, input.term, Math.max(0, toIndex)) };
}

export function toggleChip(chips: readonly Chip[], chip: Chip): Chip[] {
  const selected = new Set(chips);
  if (selected.has(chip)) selected.delete(chip);
  else selected.add(chip);
  return FIVE_YEAR_CHIPS.filter((option) => selected.has(option));
}

export function validateFiveYearText(text: string): { ok: true; value: string } | { ok: false; errors: { text: string } } {
  const value = text.trim();
  return value.length <= FIVE_YEAR_TEXT_MAX
    ? { ok: true, value }
    : { ok: false, errors: { text: "500자까지 적을 수 있어요." } };
}

export interface CoursePanelRow {
  trackId: string; courseCode: string; courseName: string; credits: number;
  category: "전기" | "전필" | "전선";
  recommendedTerm: TermKey;
  recommendedForTarget: boolean;
  existingTerm: TermKey | null;
  shared: boolean;
}

export interface CoursePanelGroup { trackId: string; hasData: boolean; rows: CoursePanelRow[] }

export interface MicroDegreeGroup {
  mdId: string; name: string; type: string; needsApplication: boolean;
  source: string; asOf: string; inconsistent: boolean;
  courses: { courseName: string; credits: number }[];
}

export const EXTERNAL_CATEGORIES = ["어학시험", "자격증", "인턴", "대외활동", "기타"] as const;
export type ExternalCategory = (typeof EXTERNAL_CATEGORIES)[number];

export function microDegreeGroups(rows: readonly MicroDegree[]): MicroDegreeGroup[] {
  const groups = new Map<string, MicroDegreeGroup>();
  for (const row of rows) {
    const group = groups.get(row.md_id);
    if (group) {
      if (group.name !== row.name || group.type !== row.type || group.needsApplication !== row.needs_application) group.inconsistent = true;
      group.courses.push({ courseName: row.course_name, credits: row.credits });
    } else groups.set(row.md_id, { mdId: row.md_id, name: row.name, type: row.type, needsApplication: row.needs_application, source: row.source, asOf: row.as_of, inconsistent: false, courses: [{ courseName: row.course_name, credits: row.credits }] });
  }
  return [...groups.values()];
}

export function validateNameInput(input: { name: string }): { ok: true; value: { name: string } } | { ok: false; errors: Partial<Record<"name", string>> } {
  const name = input.name.trim();
  if (!name) return { ok: false, errors: { name: "이름을 입력해 주세요." } };
  if (name.length > 100) return { ok: false, errors: { name: "이름은 100자까지 입력할 수 있어요." } };
  return { ok: true, value: { name } };
}

export function validateExternalInput(input: { category: string; name: string; memo: string }): { ok: true; value: { category: ExternalCategory; name: string; memo?: string } } | { ok: false; errors: Partial<Record<"category" | "name" | "memo", string>> } {
  const errors: Partial<Record<"category" | "name" | "memo", string>> = {};
  const name = input.name.trim();
  const memo = input.memo.trim();
  if (!(EXTERNAL_CATEGORIES as readonly string[]).includes(input.category)) errors.category = "종류를 골라 주세요.";
  if (!name) errors.name = "이름을 입력해 주세요.";
  else if (name.length > 100) errors.name = "이름은 100자까지 입력할 수 있어요.";
  if (memo.length > 200) errors.memo = "메모는 200자까지 입력할 수 있어요.";
  if (Object.keys(errors).length) return { ok: false, errors };
  const value: { category: ExternalCategory; name: string; memo?: string } = { category: input.category as ExternalCategory, name };
  if (memo) value.memo = memo;
  return { ok: true, value };
}

export function coursePanelRows(courses: readonly Course[], roadmap: Roadmap, options: { targetTerm: TermKey; query: string }): CoursePanelGroup[] {
  const trackIds = roadmap.track2Id === null ? [roadmap.track1Id] : [roadmap.track1Id, roadmap.track2Id];
  const codeTracks = new Map<string, Set<string>>();
  for (const course of courses) {
    if (!trackIds.includes(course.track_id)) continue;
    const tracks = codeTracks.get(course.course_code) ?? new Set<string>();
    tracks.add(course.track_id);
    codeTracks.set(course.course_code, tracks);
  }
  const existingByCode = new Map<string, TermKey>();
  for (const item of roadmap.items) {
    if (item.kind === "course" && !existingByCode.has(item.courseCode)) existingByCode.set(item.courseCode, item.term);
  }
  const query = options.query.trim().toLocaleLowerCase();
  return trackIds.map((trackId) => {
    const trackCourses = courses.filter((course) => course.track_id === trackId);
    const seen = new Set<string>();
    const unique = trackCourses.filter((course) => {
      if (seen.has(course.course_code)) return false;
      seen.add(course.course_code);
      return true;
    });
    const rows = unique.map((course): CoursePanelRow => {
      const recommendedTerm = `${course.year}-${course.semester}` as TermKey;
      return {
        trackId, courseCode: course.course_code, courseName: course.course_name, credits: course.credits,
        category: course.category, recommendedTerm,
        recommendedForTarget: !options.targetTerm.endsWith("-S") && !options.targetTerm.endsWith("-W") && recommendedTerm === options.targetTerm,
        existingTerm: existingByCode.get(course.course_code) ?? null,
        shared: (codeTracks.get(course.course_code)?.size ?? 0) > 1,
      };
    }).filter((row) => !query || `${row.courseName} ${row.courseCode}`.toLocaleLowerCase().includes(query));
    rows.sort((a, b) => Number(b.recommendedForTarget) - Number(a.recommendedForTarget)
      || TERM_ORDER.indexOf(a.recommendedTerm) - TERM_ORDER.indexOf(b.recommendedTerm)
      || unique.findIndex((course) => course.course_code === a.courseCode) - unique.findIndex((course) => course.course_code === b.courseCode));
    return { trackId, hasData: trackCourses.length > 0, rows };
  });
}

export function courseRowToItemInput(row: CoursePanelRow, targetTerm: TermKey, id: string): RoadmapItemInput {
  return { id, term: targetTerm, completed: false, kind: "course", courseCode: row.courseCode, courseName: row.courseName, credits: row.credits, trackId: row.trackId };
}

export function validateOtherCourseInput(input: { name: string; credits: string }): { ok: true; value: { name: string; credits: number } } | { ok: false; errors: Partial<Record<"name" | "credits", string>> } {
  const name = input.name.trim();
  const errors: Partial<Record<"name" | "credits", string>> = {};
  if (!name) errors.name = "과목 이름을 입력해 주세요.";
  else if (name.length > 100) errors.name = "과목 이름은 100자까지 입력할 수 있어요.";
  const rawCredits = input.credits.trim();
  const parsed = Number(rawCredits);
  if (!rawCredits) errors.credits = "학점을 입력해 주세요.";
  else if (!/^\d+(?:\.\d)?$/.test(rawCredits) || !Number.isFinite(parsed)) errors.credits = "학점은 0 이상, 소수 첫째 자리까지 입력해 주세요.";
  else if (parsed < 0) errors.credits = "학점은 0 이상 입력해 주세요.";
  else if (parsed > 99.9) errors.credits = "학점은 99.9 이하로 입력해 주세요.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { name, credits: parsed } };
}
