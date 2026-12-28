import type { PostgrestSingleResponse, SupabaseClient } from "@supabase/supabase-js";
import { RoadmapStorageError, type RoadmapRepository } from "@/lib/roadmap/repository";
import { exceedsLimit } from "@/lib/roadmap/limits";
import {
  isDatabaseId, nonCreditChecksFromRows, nonCreditCheckToRow, profileFromRow, profileToRow, roadmapFromRows, roadmapToRows,
  type FiveYearPlanRow, type ItemRow, type NonCreditCheckRow, type ProfileRow, type RoadmapRow,
} from "./rowMapping";

const roadmapColumns = "id,name,track1_id,track2_id,career,show_seasonal,is_public,is_main,created_at,updated_at";
const itemColumns = "id,roadmap_id,term,kind,course_code,track_id,program_id,md_id,category,name,credits,done,memo,position,counts_for";
const PAGE_SIZE = 1000;

function planOrEmpty(roadmapId: string, plan: FiveYearPlanRow | null | undefined): FiveYearPlanRow {
  // 계획 줄이 없으면 한 번도 저장되지 않은 계획이다. 있는 줄의 형식 오류는 변환에서 계속 거절한다.
  return plan ?? { roadmap_id: roadmapId, entries: Array.from({ length: 5 }, () => ({ chips: [], text: "" })) };
}

function unavailable(error: unknown): never {
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
    && /^[A-Za-z0-9_]{1,32}$/.test(error.code) ? error.code : "UNKNOWN";
  console.error(code);
  throw new RoadmapStorageError("unavailable");
}

// 오류 응답과 통신 자체의 reject를 같은 저장소 오류로 바꾼다.
async function run<T>(query: PromiseLike<PostgrestSingleResponse<T>>): Promise<T> {
  let result: PostgrestSingleResponse<T>;
  try { result = await query; } catch (error) { return unavailable(error); }
  if (result.error) return unavailable(result.error);
  return result.data;
}

async function readAll<T>(page: (from: number, to: number) => PromiseLike<PostgrestSingleResponse<T[]>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const batch = await run(page(from, from + PAGE_SIZE - 1));
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

// 학생 세션의 클라이언트를 받는다. INSERT의 owner_id는 auth.uid() 기본값과 RLS가 보장한다.
export function createSupabaseRepository(client: SupabaseClient, userId: string): RoadmapRepository {
  const table = (name: string) => client.from(name);
  const headers = () => readAll((from, to) => table("roadmaps").select(roadmapColumns).eq("owner_id", userId)
    .order("updated_at", { ascending: false }).order("created_at", { ascending: true }).order("id").range(from, to)
    .overrideTypes<RoadmapRow[], { merge: false }>());
  const findHeader = async (id: string): Promise<RoadmapRow | null> => {
    // UUID가 아닌 조회 ID도 로컬 저장소처럼 없는 항목으로 처리한다.
    if (!isDatabaseId(id)) return null;
    return run(table("roadmaps").select(roadmapColumns).eq("owner_id", userId).eq("id", id.toLowerCase())
      .maybeSingle().overrideTypes<RoadmapRow | null, { merge: false }>());
  };
  const primaryId = async () => {
    const rows = await run(table("roadmaps").select("id").eq("owner_id", userId).eq("is_main", true)
      .overrideTypes<{ id: string }[], { merge: false }>());
    return rows[0]?.id ?? null;
  };
  const loadRoadmap = async (row: RoadmapRow) => {
    const items = await readAll((from, to) => table("roadmap_items").select(itemColumns).eq("owner_id", userId).eq("roadmap_id", row.id)
      .order("position").order("id").range(from, to).overrideTypes<ItemRow[], { merge: false }>());
    const plan = await run(table("five_year_plans").select("roadmap_id,entries").eq("owner_id", userId).eq("roadmap_id", row.id)
      .maybeSingle().overrideTypes<FiveYearPlanRow | null, { merge: false }>());
    return roadmapFromRows(row, items, planOrEmpty(row.id, plan));
  };

  const repo: RoadmapRepository = {
    async getProfile() {
      const row = await run(table("profiles").select("entry_year,division,grade,semester").eq("owner_id", userId)
        .maybeSingle().overrideTypes<ProfileRow | null, { merge: false }>());
      return row === null ? null : profileFromRow(row);
    },
    async saveProfile(profile) {
      const row = profileToRow(profile);
      const existing = await run(table("profiles").select("owner_id").eq("owner_id", userId).maybeSingle());
      await run(existing ? table("profiles").update(row).eq("owner_id", userId) : table("profiles").insert(row));
    },
    async listRoadmaps() {
      const rows = await headers();
      if (!rows.length) return [];
      const ids = rows.map((row) => row.id);
      const [items, plans] = await Promise.all([
        readAll((from, to) => table("roadmap_items").select(itemColumns).eq("owner_id", userId).in("roadmap_id", ids)
          .order("position").order("id").range(from, to).overrideTypes<ItemRow[], { merge: false }>()),
        // 계획의 기본키는 roadmap_id라서 이것만으로 순서가 유일하다.
        readAll((from, to) => table("five_year_plans").select("roadmap_id,entries").eq("owner_id", userId).in("roadmap_id", ids)
          .order("roadmap_id").range(from, to).overrideTypes<FiveYearPlanRow[], { merge: false }>()),
      ]);
      const itemsByRoadmap = new Map<string, ItemRow[]>();
      for (const item of items) {
        const group = itemsByRoadmap.get(item.roadmap_id) ?? [];
        group.push(item);
        itemsByRoadmap.set(item.roadmap_id, group);
      }
      const plansByRoadmap = new Map(plans.map((plan) => [plan.roadmap_id, plan]));
      return rows.map((row) => {
        const plan = plansByRoadmap.get(row.id);
        return roadmapFromRows(row, itemsByRoadmap.get(row.id) ?? [], planOrEmpty(row.id, plan));
      });
    },
    async getRoadmap(id) {
      const row = await findHeader(id);
      return row === null ? null : loadRoadmap(row);
    },
    async saveRoadmap(roadmap) {
      // 모든 입력을 DB에 쓰기 전에 검증한다.
      const { header, items, plan } = roadmapToRows(roadmap);
      // 같은 학생의 다른 로드맵 항목도 upsert로 가져오지 못하게 머리 줄 쓰기 전에 확인한다.
      if (items.length) {
        const usedItems = await readAll((from, to) => table("roadmap_items").select("id,roadmap_id").eq("owner_id", userId).in("id", items.map((item) => item.id))
          .order("id").range(from, to).overrideTypes<{ id: string; roadmap_id: string }[], { merge: false }>());
        if (usedItems.some((item) => item.roadmap_id !== header.id)) throw new RoadmapStorageError("invalid");
      }
      const existing = await findHeader(header.id);
      const readPreviousItems = () => readAll((from, to) => table("roadmap_items").select("id").eq("owner_id", userId).eq("roadmap_id", header.id)
        .order("id").range(from, to).overrideTypes<{ id: string }[], { merge: false }>());
      const previous = existing ? await readPreviousItems() : [];
      const roadmapCount = existing ? 0 : (await headers()).length;
      if (exceedsLimit({ exists: existing !== null, roadmapCount, previousItemCount: previous.length, nextItemCount: items.length })) {
        throw new RoadmapStorageError("limit");
      }
      if (existing) {
        const { id, ...update } = header;
        await run(table("roadmaps").update(update).eq("owner_id", userId).eq("id", id));
      } else {
        await run(table("roadmaps").insert(header));
      }

      try {
        // 첫 저장은 머리 줄 바로 다음에 계획을 넣어 항목 저장 실패로 계획이 빠지지 않게 한다.
        if (!existing) await run(table("five_year_plans").insert(plan));
        const previousItems = existing ? previous : await readPreviousItems();
        if (items.length) await run(table("roadmap_items").upsert(items, { onConflict: "id" }));
        const currentIds = new Set(items.map((item) => item.id));
        const removedIds = previousItems.filter((item) => !currentIds.has(item.id)).map((item) => item.id);
        if (removedIds.length) {
          await run(table("roadmap_items").delete().eq("owner_id", userId).eq("roadmap_id", header.id).in("id", removedIds));
        }
        if (existing) {
          const previousPlan = await run(table("five_year_plans").select("roadmap_id").eq("owner_id", userId).eq("roadmap_id", header.id).maybeSingle());
          if (previousPlan) {
            await run(table("five_year_plans").update({ entries: plan.entries }).eq("owner_id", userId).eq("roadmap_id", header.id));
          } else {
            await run(table("five_year_plans").insert(plan));
          }
        }
        if (await primaryId() === null) await repo.setPrimaryRoadmap(header.id);
      } catch (error) {
        if (!existing) {
          try {
            // 새 머리 줄만 지운다. 항목·계획은 FK cascade로 함께 지워진다.
            await run(table("roadmaps").delete().eq("owner_id", userId).eq("id", header.id));
          } catch {
            // run이 삭제 실패 코드만 이미 기록했다. 저장 중 발생한 원래 오류를 유지한다.
          }
        }
        throw error;
      }
    },
    async deleteRoadmap(id) {
      if (!isDatabaseId(id)) return;
      const normalizedId = id.toLowerCase();
      const wasPrimary = await primaryId() === normalizedId;
      await run(table("roadmaps").delete().eq("owner_id", userId).eq("id", normalizedId));
      if (wasPrimary) {
        const next = (await headers())[0];
        if (next) await repo.setPrimaryRoadmap(next.id);
      }
    },
    getPrimaryRoadmapId: primaryId,
    async setPrimaryRoadmap(id) {
      const row = await findHeader(id);
      if (!row) throw new RoadmapStorageError("not_found");
      if (await primaryId() === row.id) return;
      await run(table("roadmaps").update({ is_main: false }).eq("owner_id", userId).eq("is_main", true));
      await run(table("roadmaps").update({ is_main: true }).eq("owner_id", userId).eq("id", row.id));
    },
    async getNonCreditChecks() {
      const rows = await run(table("non_credit_checks").select("requirement_id,done").eq("owner_id", userId)
        .overrideTypes<NonCreditCheckRow[], { merge: false }>());
      return nonCreditChecksFromRows(rows);
    },
    async setNonCreditCheck(ruleId, done) {
      const row = nonCreditCheckToRow(ruleId, done);
      const existing = await run(table("non_credit_checks").select("requirement_id").eq("owner_id", userId).eq("requirement_id", row.requirement_id).maybeSingle());
      await run(existing
        ? table("non_credit_checks").update({ done: row.done }).eq("owner_id", userId).eq("requirement_id", row.requirement_id)
        : table("non_credit_checks").insert(row));
    },
    async clearAll() {
      // 항목·5년 계획은 FK cascade로 함께 지운다. auth.users는 건드리지 않는다.
      for (const name of ["roadmaps", "profiles", "non_credit_checks"]) {
        await run(table(name).delete().eq("owner_id", userId));
      }
    },
  };
  return repo;
}
