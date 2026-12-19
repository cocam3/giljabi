import { z } from "zod";
import { TERM_ORDER } from "@/lib/roadmap/terms";

// 예시 ID도 허용한다. UUID 여부는 Supabase 저장소에서만 검사한다.
export const publicRoadmapIdSchema = z.string().min(1).max(128).refine((value) => !/[\s\u0000-\u001f\u007f]/u.test(value));
const text = (max: number) => z.string().min(1).max(max);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const commonItem = { term: z.enum(TERM_ORDER), name: text(100) };
export const publicRoadmapItemSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...commonItem, kind: z.literal("course"), courseCode: text(32), trackId: text(64) }),
  z.strictObject({ ...commonItem, kind: z.literal("otherCourse") }),
  z.strictObject({ ...commonItem, kind: z.literal("extracurricular"), programId: text(64).optional() }),
  z.strictObject({ ...commonItem, kind: z.literal("academic"), mdId: text(64).optional() }),
  z.strictObject({ ...commonItem, kind: z.literal("external"), category: z.enum(["어학시험", "자격증", "인턴", "대외활동", "기타"]) }),
]);
export const publicRoadmapSummarySchema = z.strictObject({
  id: publicRoadmapIdSchema, isExample: z.boolean(), track1Id: text(64), track2Id: text(64).nullable(),
  career: z.string().max(100), termCount: count, importCount: count,
});
export const publicRoadmapSchema = publicRoadmapSummarySchema.extend({
  showSeasonal: z.boolean(), items: z.array(publicRoadmapItemSchema).min(1),
});
export const publicRoadmapListSchema = z.strictObject({ roadmaps: z.array(publicRoadmapSummarySchema), total: count });
export const reportReasonSchema = z.enum(["privacy", "abuse", "spam", "other"]);
export const publicRoadmapFilterSchema = z.strictObject({
  trackA: z.string().max(64).optional(), trackB: z.string().max(64).optional(), career: z.string().max(100).optional(),
  type: z.enum(["student", "example"]).optional(),
  limit: z.number().int().safe().default(20), offset: z.number().int().safe().default(0),
});

export type PublicRoadmapItem = z.infer<typeof publicRoadmapItemSchema>;
export type PublicRoadmapSummary = z.infer<typeof publicRoadmapSummarySchema>;
export type PublicRoadmap = z.infer<typeof publicRoadmapSchema>;
export type PublicRoadmapList = z.infer<typeof publicRoadmapListSchema>;
export type PublicRoadmapFilter = z.input<typeof publicRoadmapFilterSchema>;
export type ReportReason = z.infer<typeof reportReasonSchema>;

// SQL 함수와 같은 페이지 상한을 두 저장소에서 적용한다.
export function normalizePublicRoadmapFilter(input: PublicRoadmapFilter) {
  const filter = publicRoadmapFilterSchema.parse(input);
  return { ...filter, limit: Math.max(1, Math.min(filter.limit, 50)), offset: Math.max(0, Math.min(filter.offset, 10000)) };
}

export interface PublicRoadmapRepository {
  list(filter: PublicRoadmapFilter): Promise<PublicRoadmapList>;
  get(id: string): Promise<PublicRoadmap | null>;
  recordImport(id: string): Promise<void>;
  report(id: string, reason: ReportReason): Promise<void>;
}
