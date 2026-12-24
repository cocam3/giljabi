import { z } from "zod";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import {
  fiveYearPlanSchema, nonCreditChecksSchema, profileSchema, roadmapItemSchema, roadmapSchema,
  type FiveYearPlan, type NonCreditChecks, type Profile, type Roadmap, type RoadmapItem,
} from "@/lib/roadmap/schema";

// 생성 도구 없이 마이그레이션의 열을 직접 정의한다. DB가 관리하는 열은 쓰기 형식에서 제외한다.
export type ProfileRow = { entry_year: number; division: string; grade: number; semester: number };
export type RoadmapInsert = {
  id: string; name: string; track1_id: string; track2_id: string | null;
  career: string; show_seasonal: boolean; is_public: boolean;
};
export type RoadmapRow = RoadmapInsert & { is_main: boolean; created_at: string; updated_at: string };
export type ItemRow = {
  id: string; roadmap_id: string; term: string; kind: RoadmapItem["kind"];
  course_code: string | null; track_id: string | null; program_id: string | null;
  md_id: string | null; category: string | null; name: string; credits: number | null;
  done: boolean; memo: string; position: number;
  counts_for: "track1" | "track2" | null;
};
export type FiveYearPlanRow = { roadmap_id: string; entries: FiveYearPlan };
export type NonCreditCheckRow = { requirement_id: string; done: boolean };

// Postgres uuid는 버전과 무관하게 이 형식을 허용한다.
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).transform((value) => value.toLowerCase());
// u 플래그에서는 정상 서로게이트 쌍을 하나의 코드 포인트로 보므로 짝 없는 것만 거절한다.
const postgresText = z.string().refine((value) => !/[\u0000\uD800-\uDFFF]/u.test(value));
const text = (max: number) => postgresText.min(1).max(max);
const dbCredits = z.number().min(0).max(99.9).refine((value) => Math.abs(value * 10 - Math.round(value * 10)) < 1e-9);
const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString());
const headerSchema = z.object({
  id: uuid, name: text(40), track1_id: text(64), track2_id: text(64).nullable(),
  career: postgresText.max(100), show_seasonal: z.boolean(), is_public: z.boolean(),
});
const rowSchema = headerSchema.extend({ is_main: z.boolean(), created_at: timestamp, updated_at: timestamp });
const itemRowSchema = z.object({
  id: uuid, roadmap_id: uuid, term: z.string(), kind: z.enum(["course", "otherCourse", "extracurricular", "academic", "external"]),
  course_code: text(32).nullable(), track_id: text(64).nullable(), program_id: text(64).nullable(),
  md_id: text(64).nullable(), category: z.enum(["어학시험", "자격증", "인턴", "대외활동", "기타"]).nullable(),
  name: text(100), credits: dbCredits.nullable(), done: z.boolean(), memo: postgresText.max(200), position: z.number().int().min(0),
  counts_for: z.enum(["track1", "track2"]).nullable(),
}).refine((row) => (row.kind === "course" ? row.course_code !== null && row.track_id !== null : row.course_code === null && row.track_id === null)
  && (["course", "otherCourse"].includes(row.kind) ? row.credits !== null : row.credits === null)
  && (row.kind === "extracurricular" || row.program_id === null)
  && (row.kind === "academic" || row.md_id === null)
  && (row.kind === "external" ? row.category !== null : row.category === null)
  && (row.kind === "course" || row.counts_for === null));
const planRowSchema = z.object({ roadmap_id: uuid, entries: fiveYearPlanSchema.refine((entries) => entries.every((entry) => postgresText.safeParse(entry.text).success)) });
const checkRowSchema = z.object({ requirement_id: text(64), done: z.boolean() });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new RoadmapStorageError("invalid");
  return result.data;
}

export function isDatabaseId(id: string): boolean {
  return uuid.safeParse(id).success;
}

export function profileToRow(profile: Profile): ProfileRow {
  const value = parse(profileSchema, profile);
  return { entry_year: value.admissionYear, division: value.dayNight, grade: value.currentYear, semester: value.currentSemester };
}

export function profileFromRow(row: ProfileRow): Profile {
  return parse(profileSchema, { admissionYear: row.entry_year, dayNight: row.division, currentYear: row.grade, currentSemester: row.semester });
}

export function itemToRow(item: RoadmapItem, roadmapId: string, position: number): ItemRow {
  const value = parse(roadmapItemSchema, item);
  return parse(itemRowSchema, {
    id: value.id, roadmap_id: roadmapId, term: value.term, kind: value.kind,
    name: value.kind === "course" ? value.courseName : value.name,
    course_code: value.kind === "course" ? value.courseCode : null,
    track_id: value.kind === "course" ? value.trackId : null,
    counts_for: value.kind === "course" ? value.countsFor ?? null : null,
    credits: value.kind === "course" || value.kind === "otherCourse" ? value.credits : null,
    program_id: value.kind === "extracurricular" ? value.programId ?? null : null,
    md_id: value.kind === "academic" ? value.mdId ?? null : null,
    category: value.kind === "external" ? value.category : null,
    done: value.completed, memo: value.memo ?? "", position,
  });
}

export function itemFromRow(row: ItemRow): RoadmapItem {
  const value = parse(itemRowSchema, row);
  const common = { id: value.id, term: value.term, kind: value.kind, completed: value.done, ...(value.memo === "" ? {} : { memo: value.memo }) };
  switch (value.kind) {
    case "course": return parse(roadmapItemSchema, { ...common, courseCode: value.course_code, courseName: value.name, credits: value.credits, trackId: value.track_id, ...(value.counts_for === null ? {} : { countsFor: value.counts_for }) });
    case "otherCourse": return parse(roadmapItemSchema, { ...common, name: value.name, credits: value.credits });
    case "extracurricular": return parse(roadmapItemSchema, { ...common, name: value.name, ...(value.program_id === null ? {} : { programId: value.program_id }) });
    case "academic": return parse(roadmapItemSchema, { ...common, name: value.name, ...(value.md_id === null ? {} : { mdId: value.md_id }) });
    case "external": return parse(roadmapItemSchema, { ...common, name: value.name, category: value.category });
  }
}

export function fiveYearPlanToRow(roadmapId: string, plan: FiveYearPlan): FiveYearPlanRow {
  const row = parse(planRowSchema, { roadmap_id: roadmapId, entries: plan });
  // jsonb::text는 JSON.stringify보다 공백이 늘어난다. 최대 5칸·500자 한도 안에서도 바이트 상한을 확인한다.
  const jsonbText = `[${row.entries.map((entry) => `{"chips": [${entry.chips.map((chip) => JSON.stringify(chip)).join(", ")}], "text": ${JSON.stringify(entry.text)}}`).join(", ")}]`;
  if (new TextEncoder().encode(jsonbText).length > 16000) throw new RoadmapStorageError("invalid");
  return row;
}

export function fiveYearPlanFromRow(row: FiveYearPlanRow): FiveYearPlan {
  return parse(planRowSchema, row).entries;
}

export function roadmapToRows(roadmap: Roadmap) {
  const value = parse(roadmapSchema, roadmap);
  const header: RoadmapInsert = parse(headerSchema, {
    id: value.id, name: value.name, track1_id: value.track1Id, track2_id: value.track2Id,
    career: value.career, show_seasonal: value.showSeasonal, is_public: value.isPublic,
  });
  const items = value.items.map((item, index) => itemToRow(item, value.id, index));
  if (new Set(items.map((item) => item.id.toLowerCase())).size !== items.length) throw new RoadmapStorageError("invalid");
  return { header, items, plan: fiveYearPlanToRow(value.id, value.fiveYearPlan) };
}

export function roadmapFromRows(row: RoadmapRow, itemRows: ItemRow[], plan: FiveYearPlanRow): Roadmap {
  const value = parse(rowSchema, row);
  const items = parse(z.array(itemRowSchema), itemRows).sort((a, b) => a.position - b.position);
  const planRow = parse(planRowSchema, plan);
  if (items.some((item) => item.roadmap_id !== value.id) || planRow.roadmap_id !== value.id
    || new Set(items.map((item) => item.id)).size !== items.length) throw new RoadmapStorageError("invalid");
  return parse(roadmapSchema, {
    id: value.id, name: value.name, track1Id: value.track1_id, track2Id: value.track2_id,
    career: value.career, showSeasonal: value.show_seasonal, isPublic: value.is_public,
    createdAt: value.created_at, updatedAt: value.updated_at,
    items: items.map(itemFromRow), fiveYearPlan: fiveYearPlanFromRow(planRow),
  });
}

export function nonCreditCheckToRow(ruleId: string, done: boolean): NonCreditCheckRow {
  return parse(checkRowSchema, { requirement_id: ruleId.trim(), done });
}

export function nonCreditChecksFromRows(rows: NonCreditCheckRow[]): NonCreditChecks {
  const values = parse(z.array(checkRowSchema), rows);
  return parse(nonCreditChecksSchema, Object.fromEntries(values.map((row) => [row.requirement_id, row.done])));
}
