import { describe, expect, it } from "vitest";
import {
  fiveYearPlanFromRow, fiveYearPlanToRow, itemFromRow, itemToRow, nonCreditChecksFromRows, nonCreditCheckToRow,
  profileFromRow, profileToRow, roadmapFromRows, roadmapToRows,
} from "@/lib/db/rowMapping";
import { createRoadmap } from "@/lib/roadmap/ops";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import type { RoadmapItem } from "@/lib/roadmap/schema";

const id = "00000000-0000-4000-8000-000000000010";
const itemId = "00000000-0000-4000-8000-000000000011";
const invalid = new RoadmapStorageError("invalid");
const common = { id: itemId, term: "1-1" as const, completed: false };
const items: RoadmapItem[] = [
  { ...common, kind: "course", courseCode: "FAKE-C", courseName: "가짜 과목", credits: 3, trackId: "FAKE-T" },
  { ...common, kind: "otherCourse", name: "가짜 교과", credits: 1 },
  { ...common, kind: "extracurricular", name: "가짜 비교과", programId: "FAKE-P" },
  { ...common, kind: "academic", name: "가짜 학사", mdId: "FAKE-M" },
  { ...common, kind: "external", name: "가짜 외부 활동", category: "기타" },
];
const roadmap = () => createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T", track2Id: null, career: "" }, { id, now: new Date("2026-12-02T00:00:00Z") });
const toReadRows = () => {
  const saved = { ...roadmap(), items: items.map((item, index) => ({ ...item, id: `00000000-0000-4000-8000-${String(index + 20).padStart(12, "0")}` })) };
  const rows = roadmapToRows(saved);
  return { saved, ...rows, row: { ...rows.header, is_main: true, created_at: saved.createdAt, updated_at: saved.updatedAt } };
};

describe("DB 행 양방향 변환", () => {
  it.each(["track1", "track2"] as const)("교과 countsFor %s를 비공개 DB 열에 왕복한다", (countsFor) => {
    const item = { ...items[0], countsFor } as RoadmapItem;
    const row = itemToRow(item, id, 0);
    expect(row.counts_for).toBe(countsFor);
    expect(itemFromRow(row)).toEqual(item);
  });
  it("옛 교과의 NULL은 선택 생략으로 읽고 다른 종류는 NULL만 쓴다", () => {
    const row = itemToRow(items[0], id, 0);
    expect(row.counts_for).toBeNull();
    expect(itemFromRow(row)).not.toHaveProperty("countsFor");
    for (const item of items.slice(1)) {
      expect(itemToRow(item, id, 0).counts_for).toBeNull();
      expect(() => itemFromRow({ ...itemToRow(item, id, 0), counts_for: "track2" })).toThrow(invalid);
    }
  });
  it("잘못된 counts_for를 기본값으로 숨기지 않는다", () => {
    const row = itemToRow(items[0], id, 0);
    expect(() => itemFromRow({ ...row, counts_for: "track3" } as unknown as typeof row)).toThrow(invalid);
    expect(() => itemToRow({ ...items[0], countsFor: "track3" } as unknown as RoadmapItem, id, 0)).toThrow(invalid);
  });
  it.each(items)("$kind 항목의 필드와 메모가 왕복한다", (item) => {
    expect(itemFromRow(itemToRow(item, id, 2))).toEqual(item);
    const withMemo = { ...item, completed: true, memo: "가짜 메모" };
    expect(itemFromRow(itemToRow(withMemo, id, 0))).toEqual(withMemo);
  });
  it("빈 메모는 DB의 빈 문자열과 T-004의 생략으로 변환한다", () => {
    const row = itemToRow({ ...items[0], memo: "" }, id, 0);
    expect(row.memo).toBe("");
    expect(itemFromRow(row)).not.toHaveProperty("memo");
  });
  it.each(["extracurricular", "academic"] as const)("%s의 선택 ID가 없어도 왕복한다", (kind) => {
    const item = { ...common, kind, name: "가짜 활동" };
    expect(itemFromRow(itemToRow(item, id, 0))).toEqual(item);
  });
  it.each([0, 0.1, 2.3, 99.9])("학점 %s를 허용한다", (credits) => {
    const item = { ...items[1], credits } as RoadmapItem;
    expect(itemFromRow(itemToRow(item, id, 0))).toEqual(item);
  });
  it.each([100, 3.25, -1, NaN, Infinity])("학점 %s는 쓰기·읽기 모두 invalid다", (credits) => {
    expect(() => itemToRow({ ...items[1], credits } as RoadmapItem, id, 0)).toThrow(invalid);
    expect(() => itemFromRow({ ...itemToRow(items[1], id, 0), credits })).toThrow(invalid);
  });
  it.each(["old-id", "", "00000000-0000-4000-8000-00000000001Z"])("UUID가 아닌 %s를 저장 전에 거절한다", (badId) => {
    expect(() => roadmapToRows({ ...roadmap(), id: badId })).toThrow(invalid);
    expect(() => roadmapToRows({ ...roadmap(), items: [{ ...items[0], id: badId }] })).toThrow(invalid);
  });
  it("항목 순서를 position으로 보존하고 같은 ID의 중복은 거절한다", () => {
    const { row, items: rows, plan, saved } = toReadRows();
    expect(rows.map((item) => item.position)).toEqual([0, 1, 2, 3, 4]);
    expect(roadmapFromRows(row, [...rows].reverse(), plan)).toEqual(saved);
    expect(() => roadmapToRows({ ...saved, items: [items[0], items[0]] })).toThrow(invalid);
  });
  it("대문자 UUID도 DB의 소문자 표기로 통일한다", () => {
    const upperId = "ABCDEFAB-CDEF-4ABC-8ABC-ABCDEFABCDEF";
    const rows = roadmapToRows({ ...roadmap(), id: upperId, items: [{ ...items[0], id: upperId }] });
    expect(rows.header.id).toBe(upperId.toLowerCase());
    expect(rows.items[0].id).toBe(upperId.toLowerCase());
    expect(rows.items[0].roadmap_id).toBe(upperId.toLowerCase());
    expect(rows.plan.roadmap_id).toBe(upperId.toLowerCase());
  });
  it("기본 정보·비학점 체크·5년 계획을 왕복한다", () => {
    const profile = { admissionYear: 2025, dayNight: "야간" as const, currentYear: 2 as const, currentSemester: 2 as const };
    expect(profileFromRow(profileToRow(profile))).toEqual(profile);
    const plan = roadmap().fiveYearPlan;
    plan[0] = { chips: ["취업", "자격증"], text: "가짜 계획" };
    expect(fiveYearPlanFromRow(fiveYearPlanToRow(id, plan))).toEqual(plan);
    expect(nonCreditChecksFromRows([nonCreditCheckToRow(" FAKE-1 ", false), nonCreditCheckToRow("FAKE-2", true)]))
      .toEqual({ "FAKE-1": false, "FAKE-2": true });
  });
  it("DB 시각의 오프셋을 T-004의 UTC 시각으로 바꾼다", () => {
    const { row, items: rows, plan, saved } = toReadRows();
    expect(roadmapFromRows({ ...row, updated_at: "2026-12-02T09:00:00+09:00" }, rows, plan)).toEqual(saved);
  });
  it("스키마 밖 필드는 쓰기 payload에 섞이지 않는다", () => {
    const { header } = roadmapToRows({ ...roadmap(), owner_id: "discard", is_hidden: true } as ReturnType<typeof roadmap>);
    expect(Object.keys(header).sort()).toEqual(["id", "name", "track1_id", "track2_id", "career", "show_seasonal", "is_public"].sort());
  });
  it("DB 길이 상한을 넘어서는 입력은 invalid다", () => {
    expect(() => roadmapToRows({ ...roadmap(), track1Id: "x".repeat(65) })).toThrow(invalid);
    expect(() => itemToRow({ ...items[1], name: "x".repeat(101) } as RoadmapItem, id, 0)).toThrow(invalid);
    expect(() => nonCreditCheckToRow("x".repeat(65), true)).toThrow(invalid);
  });
  describe.each([
    { label: "U+0000", character: "\u0000" },
    { label: "짝 없는 상위 서러게이트", character: "\uD800" },
    { label: "짝 없는 하위 서러게이트", character: "\uDFFF" },
  ])("Postgres가 거절하는 $label", ({ character }) => {
    const value = `가짜${character}내용`;
    it.each(items)("$kind 항목 이름은 roadmapToRows에서 invalid다", (item) => {
      const bad = item.kind === "course" ? { ...item, courseName: value } : { ...item, name: value };
      expect(() => roadmapToRows({ ...roadmap(), items: [bad] })).toThrow(invalid);
    });
    it.each(["name", "career", "memo", "plan"])("%s 글은 roadmapToRows에서 invalid다", (field) => {
      const saved = { ...roadmap(), items: [items[0]] };
      if (field === "name" || field === "career") saved[field] = value;
      else if (field === "memo") saved.items[0] = { ...saved.items[0], memo: value };
      else saved.fiveYearPlan[4].text = value;
      expect(() => roadmapToRows(saved)).toThrow(invalid);
    });
  });
  it("정상 서러게이트 쌍인 이모지는 모든 글 필드에서 보존한다", () => {
    const value = "가짜😀계획";
    const saved = { ...roadmap(), name: value, career: value, items: items.map((item, index) => ({
      ...item, id: `00000000-0000-4000-8000-${String(index + 20).padStart(12, "0")}`, memo: value,
      ...(item.kind === "course" ? { courseName: value } : { name: value }),
    })) };
    saved.fiveYearPlan[0].text = value;
    const rows = roadmapToRows(saved);
    expect(roadmapFromRows({ ...rows.header, is_main: false, created_at: saved.createdAt, updated_at: saved.updatedAt }, rows.items, rows.plan)).toEqual(saved);
  });
  it("깨진 DB 로드맵·항목·5년 계획을 버리거나 기본값으로 숨기지 않는다", () => {
    const { row, items: rows, plan } = toReadRows();
    for (const patch of [{ name: "" }, { updated_at: "bad" }, { is_public: "yes" }, { track1_id: null }]) {
      expect(() => roadmapFromRows({ ...row, ...patch } as typeof row, rows, plan)).toThrow(invalid);
    }
    for (const patch of [{ kind: "bad" }, { done: undefined }, { course_code: null }, { position: -1 }, { roadmap_id: itemId }]) {
      expect(() => roadmapFromRows(row, [{ ...rows[0], ...patch } as typeof rows[number]], plan)).toThrow(invalid);
    }
    expect(() => roadmapFromRows(row, rows, { ...plan, entries: [] })).toThrow(invalid);
    expect(() => roadmapFromRows(row, rows, { ...plan, roadmap_id: itemId })).toThrow(invalid);
    expect(() => profileFromRow({ entry_year: 0, division: "주간", grade: 1, semester: 1 })).toThrow(invalid);
    expect(() => nonCreditChecksFromRows([{ requirement_id: "FAKE", done: "yes" as unknown as boolean }])).toThrow(invalid);
  });
});
