import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { TERM_ORDER } from "@/lib/roadmap/terms";
import { isDatabaseId } from "./rowMapping";
import {
  normalizePublicRoadmapFilter, publicRoadmapListSchema, publicRoadmapSchema, reportReasonSchema,
  type PublicRoadmapItem, type PublicRoadmapRepository, type PublicRoadmapSummary,
} from "./publicRoadmaps";

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const summaryRow = z.strictObject({
  id: z.string(), is_example: z.boolean(), track1_id: z.string(), track2_id: z.string().nullable(),
  career: z.string(), term_count: count, import_count: count,
});
const listRows = z.array(summaryRow.extend({ total_count: count }));
const itemRow = z.strictObject({
  term: z.enum(TERM_ORDER), kind: z.enum(["course", "otherCourse", "extracurricular", "academic", "external"]), name: z.string(),
  course_code: z.string().nullable(), track_id: z.string().nullable(), program_id: z.string().nullable(),
  md_id: z.string().nullable(), category: z.enum(["어학시험", "자격증", "인턴", "대외활동", "기타"]).nullable(),
}).refine((row) => (row.kind === "course" ? row.course_code !== null && row.track_id !== null : row.course_code === null && row.track_id === null)
  && (row.kind === "extracurricular" || row.program_id === null)
  && (row.kind === "academic" || row.md_id === null)
  && (row.kind === "external" ? row.category !== null : row.category === null));
const detailRow = summaryRow.extend({ show_seasonal: z.boolean(), items: z.array(itemRow) }).nullable();

function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new RoadmapStorageError("unavailable");
  return result.data;
}

function summary(row: z.infer<typeof summaryRow>): PublicRoadmapSummary {
  return { id: row.id, isExample: row.is_example, track1Id: row.track1_id, track2Id: row.track2_id,
    career: row.career, termCount: row.term_count, importCount: row.import_count };
}

function item(row: z.infer<typeof itemRow>): PublicRoadmapItem {
  switch (row.kind) {
    case "course": return { term: row.term, kind: row.kind, name: row.name, courseCode: row.course_code!, trackId: row.track_id! };
    case "otherCourse": return { term: row.term, kind: row.kind, name: row.name };
    case "extracurricular": return { term: row.term, kind: row.kind, name: row.name, ...(row.program_id === null ? {} : { programId: row.program_id }) };
    case "academic": return { term: row.term, kind: row.kind, name: row.name, ...(row.md_id === null ? {} : { mdId: row.md_id }) };
    case "external": return { term: row.term, kind: row.kind, name: row.name, category: row.category! };
  }
}

// 익명 키와 현재 학생 세션을 쓰는 클라이언트만 받는다. 테이블 직접 조회는 하지 않는다.
export function createPublicSupabaseRepository(client: SupabaseClient): PublicRoadmapRepository {
  const rpc = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    try {
      const result = await client.rpc(name, args);
      if (result.error) throw new RoadmapStorageError("unavailable");
      return result.data;
    } catch {
      // DB·통신 오류의 원문은 전파하거나 기록하지 않는다.
      throw new RoadmapStorageError("unavailable");
    }
  };
  return {
    async list(input) {
      const filter = normalizePublicRoadmapFilter(input);
      const args = { p_track_a: filter.trackA || null, p_track_b: filter.trackB || null, p_career: filter.career || null,
        p_example: filter.type === undefined ? null : filter.type === "example", p_limit: filter.limit, p_offset: filter.offset };
      const rows = validate(listRows, await rpc("list_public_roadmaps", args));
      // SQL의 window count는 빈 페이지에는 없다. 첫 행만 다시 조회해 전체 수를 보존한다.
      const totalRows = rows.length || filter.offset === 0 ? rows
        : validate(listRows, await rpc("list_public_roadmaps", { ...args, p_limit: 1, p_offset: 0 }));
      return validate(publicRoadmapListSchema, { roadmaps: rows.map(summary), total: totalRows[0]?.total_count ?? 0 });
    },
    async get(id) {
      if (!isDatabaseId(id)) return null;
      const row = validate(detailRow, await rpc("get_public_roadmap", { p_id: id.toLowerCase() }));
      if (row === null) return null;
      return validate(publicRoadmapSchema, {
        id: row.id, isExample: row.is_example, track1Id: row.track1_id, track2Id: row.track2_id,
        career: row.career, termCount: row.term_count, importCount: row.import_count,
        showSeasonal: row.show_seasonal, items: row.items.map(item),
      });
    },
    async recordImport(id) {
      if (!isDatabaseId(id)) return;
      await rpc("record_roadmap_import", { p_id: id.toLowerCase() });
    },
    async report(id, reason) {
      if (!reportReasonSchema.safeParse(reason).success) throw new RoadmapStorageError("invalid");
      if (!isDatabaseId(id)) return;
      await rpc("report_public_roadmap", { p_id: id.toLowerCase(), p_reason: reason });
    },
  };
}
