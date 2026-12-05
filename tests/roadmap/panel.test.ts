import { describe, expect, it } from "vitest";
import type { Course, MicroDegree } from "@/lib/data/schemas";
import { addItem, addItemAt, createRoadmap, roadmapSchema, updateFiveYearPlan } from "@/lib/roadmap";
import { chipSchema } from "@/lib/roadmap/schema";
import { coursePanelRows, courseRowToItemInput, FIVE_YEAR_CHIPS, FIVE_YEAR_TEXT_MAX, microDegreeGroups, toggleChip, validateExternalInput, validateFiveYearText, validateNameInput, validateOtherCourseInput } from "@/lib/roadmap/panel";

const course = (trackId: string, code: string, name: string, year: number, semester: number): Course => ({
  track_id: trackId, course_code: code, course_name: name, year, semester, category: "전선", credits: 3,
  source: "https://example.com", as_of: "2026-01-01",
});
const courses: Course[] = [
  course("FAKE-T1", "FAKE-C21", "가짜 2-1", 2, 1),
  course("FAKE-T1", "FAKE-C11", "가짜 1-1", 1, 1),
  course("FAKE-T1", "FAKE-C12", "가짜 1-2", 1, 2),
  course("FAKE-T1", "FAKE-C12", "가짜 중복 행", 1, 2),
  course("FAKE-T2", "FAKE-C21", "가짜 2-1 공통", 2, 1),
  course("FAKE-T2", "FAKE-C22", "가짜 T2", 2, 2),
  course("FAKE-OTHER", "FAKE-CXX", "가짜 다른 트랙", 1, 1),
];
const createPlan = (track2Id: string | null = null) => createRoadmap({ name: "가짜 계획", track1Id: "FAKE-T1", track2Id, career: "" }, { id: "FAKE-PLAN", now: new Date("2026-01-01T00:00:00.000Z") });

describe("five-year plan helpers", () => {
  it("uses the chip schema options as its choices", () => {
    expect(FIVE_YEAR_CHIPS).toEqual(chipSchema.options);
  });
  it("toggles chips on and off without mutating its input", () => {
    const frozen = Object.freeze(["취업"] as const);
    expect(toggleChip(frozen, "대학원")).toEqual(["대학원", "취업"]);
    expect(toggleChip(frozen, "취업")).toEqual([]);
    expect(frozen).toEqual(["취업"]);
  });
  it("returns chip selections in schema order regardless of toggle order", () => {
    expect(toggleChip(toggleChip([], "이직"), "자격증")).toEqual(["자격증", "이직"]);
    expect(toggleChip(["이직", "자격증"], "시험")).toEqual(["자격증", "시험", "이직"]);
  });
  it("trims text, accepts blank text and the maximum length, and rejects overlong text", () => {
    expect(validateFiveYearText("")).toEqual({ ok: true, value: "" });
    expect(validateFiveYearText("   ")).toEqual({ ok: true, value: "" });
    expect(validateFiveYearText("  FAKE-계획  ")).toEqual({ ok: true, value: "FAKE-계획" });
    expect(validateFiveYearText("가".repeat(FIVE_YEAR_TEXT_MAX))).toEqual({ ok: true, value: "가".repeat(FIVE_YEAR_TEXT_MAX) });
    expect(validateFiveYearText("가".repeat(FIVE_YEAR_TEXT_MAX + 1))).toEqual({ ok: false, errors: { text: "500자까지 적을 수 있어요." } });
    expect(validateFiveYearText(` ${"가".repeat(FIVE_YEAR_TEXT_MAX)} `)).toEqual({ ok: true, value: "가".repeat(FIVE_YEAR_TEXT_MAX) });
  });
  it("saves helper results through updateFiveYearPlan and keeps other years unchanged", () => {
    const roadmap = createPlan();
    const chips = toggleChip([], "취업");
    const text = validateFiveYearText(" FAKE-계획 ");
    expect(text.ok).toBe(true);
    if (!text.ok) throw new Error("검사 실패");
    const updated = updateFiveYearPlan(roadmap, 2, { chips, text: text.value });
    expect(roadmapSchema.parse(updated).fiveYearPlan[2]).toEqual({ chips: ["취업"], text: "FAKE-계획" });
    expect(updated.fiveYearPlan.filter((_, index) => index !== 2)).toEqual(roadmap.fiveYearPlan.filter((_, index) => index !== 2));
  });
});

describe("coursePanelRows", () => {
  it("returns only the first track group when there is no second track", () => {
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" }).map((group) => group.trackId)).toEqual(["FAKE-T1"]);
  });
  it("returns first and second track groups in order", () => {
    expect(coursePanelRows(courses, createPlan("FAKE-T2"), { targetTerm: "1-1", query: "" }).map((group) => group.trackId)).toEqual(["FAKE-T1", "FAKE-T2"]);
  });
  it("does not show courses from other tracks", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.some((row) => row.courseCode === "FAKE-CXX")).toBe(false);
  });
  it("keeps one row for duplicate codes within a track", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.filter((row) => row.courseCode === "FAKE-C12")).toHaveLength(1);
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C12")?.courseName).toBe("가짜 1-2");
  });
  it("puts the target recommendation first, then sorts remaining recommendations by term", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "2-1", query: "" });
    expect(groups[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C21", "FAKE-C11", "FAKE-C12"]);
  });
  it("keeps term order without target priority for seasonal targets", () => {
    const groups = coursePanelRows(courses, createPlan(), { targetTerm: "1-S", query: "" });
    expect(groups[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C11", "FAKE-C12", "FAKE-C21"]);
    expect(groups[0].rows.some((row) => row.recommendedForTarget)).toBe(false);
  });
  it("reports an existing course term in both track groups", () => {
    const plan = createPlan("FAKE-T2");
    const added = addItem(plan, { id: "FAKE-ITEM", term: "3-2", completed: false, kind: "course", courseCode: "FAKE-C21", courseName: "가짜 과목", credits: 3, trackId: "FAKE-T1" });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const groups = coursePanelRows(courses, added.roadmap, { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C21")?.existingTerm).toBe("3-2");
    expect(groups[1].rows.find((row) => row.courseCode === "FAKE-C21")?.existingTerm).toBe("3-2");
  });
  it("marks courses shared across both selected tracks", () => {
    const groups = coursePanelRows(courses, createPlan("FAKE-T2"), { targetTerm: "1-1", query: "" });
    expect(groups[0].rows.find((row) => row.courseCode === "FAKE-C21")?.shared).toBe(true);
    expect(groups[1].rows.find((row) => row.courseCode === "FAKE-C21")?.shared).toBe(true);
  });
  it("filters by partial name and code without case sensitivity or surrounding spaces", () => {
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: " 가짜 1-2 " })[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C12"]);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "fake-c21" })[0].rows.map((row) => row.courseCode)).toEqual(["FAKE-C21"]);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: " " })[0].rows).toHaveLength(3);
    expect(coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "없는값" })[0].rows).toEqual([]);
  });
  it("marks a track without course rows as having no data", () => {
    const groups = coursePanelRows(courses, createPlan("FAKE-MISSING"), { targetTerm: "1-1", query: "" });
    expect(groups[1]).toEqual({ trackId: "FAKE-MISSING", hasData: false, rows: [] });
  });
  it("converts a row to an input accepted by addItem and rejects a duplicate", () => {
    const row = coursePanelRows(courses, createPlan(), { targetTerm: "1-1", query: "" })[0].rows[0];
    const input = courseRowToItemInput(row, "2-1", "FAKE-ITEM");
    const first = addItem(createPlan(), input);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(addItem(first.roadmap, { ...input, id: "FAKE-ITEM-2" })).toEqual({ ok: false, reason: "duplicate", existingTerm: "2-1" });
  });
});

describe("addItemAt", () => {
  const base = createPlan();
  const courseItem = (id: string, term: "1-1" | "2-1") => ({ id, term, completed: false, kind: "course" as const, courseCode: `FAKE-AT-${id}`, courseName: `가짜 ${id}`, credits: 3, trackId: "FAKE-T1" });
  const populated = [courseItem("FAKE-AT-A", "1-1"), courseItem("FAKE-AT-B", "1-1"), courseItem("FAKE-AT-C", "1-1"), courseItem("FAKE-AT-OTHER", "2-1")]
    .reduce((roadmap, item) => {
      const result = addItem(roadmap, item);
      if (!result.ok) throw new Error("가짜 과목 추가 실패");
      return result.roadmap;
    }, base);
  const input = courseItem("FAKE-AT-NEW", "1-1");

  it.each([3, 99])("keeps a new item at the end when toIndex is %i", (toIndex) => {
    const result = addItemAt(populated, input, toIndex);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("추가 실패");
    expect(result.roadmap.items.filter((item) => item.term === "1-1").map((item) => item.id)).toEqual(["FAKE-AT-A", "FAKE-AT-B", "FAKE-AT-C", "FAKE-AT-NEW"]);
  });
  it("inserts into the middle and preserves other term ordering", () => {
    const result = addItemAt(populated, input, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("추가 실패");
    expect(result.roadmap.items.filter((item) => item.term === "1-1").map((item) => item.id)).toEqual(["FAKE-AT-A", "FAKE-AT-NEW", "FAKE-AT-B", "FAKE-AT-C"]);
    expect(result.roadmap.items.filter((item) => item.term === "2-1").map((item) => item.id)).toEqual(["FAKE-AT-OTHER"]);
    expect(roadmapSchema.parse(result.roadmap)).toEqual(result.roadmap);
  });
  it.each([0, -10])("inserts at the beginning for toIndex %i", (toIndex) => {
    const result = addItemAt(populated, input, toIndex);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("추가 실패");
    expect(result.roadmap.items.filter((item) => item.term === "1-1").map((item) => item.id)).toEqual(["FAKE-AT-NEW", "FAKE-AT-A", "FAKE-AT-B", "FAKE-AT-C"]);
  });
  it("returns a duplicate result unchanged and does not mutate the roadmap", () => {
    const course = courseItem("FAKE-AT-DUP-OLD", "2-1");
    const withExisting = addItem(populated, course);
    if (!withExisting.ok) throw new Error("가짜 과목 추가 실패");
    const snapshot = structuredClone(withExisting.roadmap);
    const duplicate = addItemAt(withExisting.roadmap, { ...course, id: "FAKE-AT-DUP-NEW", term: "1-1" }, 0);
    expect(duplicate).toEqual({ ok: false, reason: "duplicate", existingTerm: "2-1" });
    expect(withExisting.roadmap).toEqual(snapshot);
  });
  it("inserts academic microdegree items in the middle", () => {
    const first = addItem(base, { id: "FAKE-ACA-FIRST", term: "1-1", completed: false, kind: "academic", name: "가짜 제도 하나" });
    const second = first.ok ? addItem(first.roadmap, { id: "FAKE-ACA-LAST", term: "1-1", completed: false, kind: "academic", name: "가짜 제도 둘", mdId: "FAKE-MD" }) : first;
    if (!second.ok) throw new Error("가짜 제도 추가 실패");
    const result = addItemAt(second.roadmap, { id: "FAKE-ACA-MIDDLE", term: "1-1", completed: false, kind: "academic", name: "가짜 제도 가운데", mdId: "FAKE-MD-2" }, 1);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("가짜 제도 추가 실패");
    expect(result.roadmap.items.filter((item) => item.term === "1-1").map((item) => item.id)).toEqual(["FAKE-ACA-FIRST", "FAKE-ACA-MIDDLE", "FAKE-ACA-LAST"]);
  });
});

describe("validateOtherCourseInput", () => {
  it.each(["3", "0", "0.5", "99.9"]) ("accepts %s credits", (credits) => {
    expect(validateOtherCourseInput({ name: " 가짜 기타 과목 ", credits })).toEqual({ ok: true, value: { name: "가짜 기타 과목", credits: Number(credits) } });
  });
  it("rejects an empty or whitespace-only name", () => {
    for (const name of ["", "   "]) {
      const result = validateOtherCourseInput({ name, credits: "3" });
      expect(result.ok).toBe(false);
      if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeUndefined(); }
    }
  });
  it("accepts a 100-character name and rejects a longer one", () => {
    expect(validateOtherCourseInput({ name: "가".repeat(100), credits: "3" }).ok).toBe(true);
    const result = validateOtherCourseInput({ name: "가".repeat(101), credits: "3" });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeUndefined(); }
  });
  it.each(["", "문자", "-1", "100", "1.25"]) ("rejects credits %s", (credits) => {
    const result = validateOtherCourseInput({ name: "가짜 과목", credits });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.credits).toBeDefined(); expect(result.errors.name).toBeUndefined(); }
  });
  it("rejects decimal forms without digits on either side of the point", () => {
    for (const credits of ["3.", ".5"]) {
      const result = validateOtherCourseInput({ name: "가짜 과목", credits });
      expect(result.ok).toBe(false);
      if (!result.ok) { expect(result.errors.credits).toBeDefined(); expect(result.errors.name).toBeUndefined(); }
    }
  });
  it("trims surrounding spaces from credits", () => {
    expect(validateOtherCourseInput({ name: "가짜 과목", credits: " 3 " })).toEqual({ ok: true, value: { name: "가짜 과목", credits: 3 } });
  });
  it("reports both name and credit errors together", () => {
    const result = validateOtherCourseInput({ name: "", credits: "3." });
    expect(result.ok).toBe(false);
    if (!result.ok) { expect(result.errors.name).toBeDefined(); expect(result.errors.credits).toBeDefined(); }
  });
});

const md = (patch: Partial<MicroDegree> = {}): MicroDegree => ({ md_id: "FAKE-MD1", name: "가짜 제도", type: "가짜 종류", needs_application: false, course_name: "가짜 과목", credits: 3, source: "가짜 출처", as_of: "2026-01-01", ...patch });
describe("microDegreeGroups", () => {
  it("groups rows, preserves course order and first-seen group order", () => {
    expect(microDegreeGroups([md(), md({ course_name: "가짜 둘" }), md({ md_id: "FAKE-MD2", name: "가짜 제도 둘" })])).toEqual([
      expect.objectContaining({ mdId: "FAKE-MD1", courses: [{ courseName: "가짜 과목", credits: 3 }, { courseName: "가짜 둘", credits: 3 }] }),
      expect.objectContaining({ mdId: "FAKE-MD2" }),
    ]);
  });
  it("returns an empty array for no rows", () => { expect(microDegreeGroups([])).toEqual([]); });
  it.each([
    [md({ name: "가짜 다른 이름" }), "name"], [md({ type: "가짜 다른 종류" }), "type"], [md({ needs_application: true }), "needsApplication"],
  ] as const)("flags inconsistent %s values", (changed, field) => {
    const [group] = microDegreeGroups([md(), changed]);
    expect(group.inconsistent).toBe(true);
    expect(group[field]).toBe(field === "name" ? "가짜 제도" : field === "type" ? "가짜 종류" : false);
  });
  it("keeps consistent groups consistent", () => { expect(microDegreeGroups([md(), md()])[0].inconsistent).toBe(false); });
});

describe("validateNameInput", () => {
  it("trims valid names", () => { expect(validateNameInput({ name: " 가짜 이름 " })).toEqual({ ok: true, value: { name: "가짜 이름" } }); });
  it.each(["", "   "]) ("rejects blank name %j", (name) => { expect(validateNameInput({ name }).ok).toBe(false); });
  it("accepts 100 characters and rejects 101", () => { expect(validateNameInput({ name: "가".repeat(100) }).ok).toBe(true); expect(validateNameInput({ name: "가".repeat(101) }).ok).toBe(false); });
});

describe("validateExternalInput", () => {
  it("trims valid name and memo", () => { expect(validateExternalInput({ category: "기타", name: " 가짜 활동 ", memo: " 메모 " })).toEqual({ ok: true, value: { category: "기타", name: "가짜 활동", memo: "메모" } }); });
  it.each([["", "가짜 이름", "category"], ["없는 종류", "가짜 이름", "category"]] as const)("rejects invalid category %j", (category, name, key) => {
    const result = validateExternalInput({ category, name, memo: "" });
    expect(result.ok === false && Object.keys(result.errors)).toEqual([key]);
  });
  it("rejects an empty or whitespace-only name", () => {
    for (const name of ["", "   "]) {
      const result = validateExternalInput({ category: "기타", name, memo: "" });
      expect(result.ok === false && Object.keys(result.errors)).toEqual(["name"]);
    }
  });
  it("accepts a 100-character name and rejects 101", () => {
    expect(validateExternalInput({ category: "기타", name: "가".repeat(100), memo: "" }).ok).toBe(true);
    const result = validateExternalInput({ category: "기타", name: "가".repeat(101), memo: "" });
    expect(result.ok === false && Object.keys(result.errors)).toEqual(["name"]);
  });
  it("accepts 200 memo characters and rejects 201", () => {
    expect(validateExternalInput({ category: "인턴", name: "가짜", memo: "가".repeat(200) }).ok).toBe(true);
    const result = validateExternalInput({ category: "인턴", name: "가짜", memo: "가".repeat(201) });
    expect(result.ok === false && Object.keys(result.errors)).toEqual(["memo"]);
  });
  it("reports category, name, and memo errors together", () => {
    const result = validateExternalInput({ category: "없는 종류", name: " ", memo: "가".repeat(201) });
    expect(result.ok === false && Object.keys(result.errors).sort()).toEqual(["category", "memo", "name"]);
  });
  it("omits empty and whitespace-only memo", () => {
    for (const memo of ["", "  "]) {
      const result = validateExternalInput({ category: "기타", name: "가짜", memo });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error("검사 실패");
      expect("memo" in result.value).toBe(false);
    }
  });
  it("accepts validated items for all requested kinds through addItem and roadmapSchema", () => {
    const name = validateNameInput({ name: "가짜 직접 입력" });
    const external = validateExternalInput({ category: "기타", name: "가짜 교외활동", memo: "가짜 메모" });
    expect(name.ok).toBe(true);
    expect(external.ok).toBe(true);
    if (!name.ok || !external.ok) throw new Error("검사 실패");

    const extracurricular = addItem(createPlan(), { id: "FAKE-EXTRA", term: "1-1", completed: false, kind: "extracurricular", ...name.value });
    expect(extracurricular.ok).toBe(true);
    if (!extracurricular.ok) throw new Error("검사 실패");
    const extracurricularItems = roadmapSchema.parse(extracurricular.roadmap).items;
    expect(extracurricularItems).toContainEqual(expect.objectContaining({ kind: "extracurricular", name: "가짜 직접 입력" }));
    const extracurricularItem = extracurricularItems.find((item) => item.id === "FAKE-EXTRA");
    expect(extracurricularItem?.kind === "extracurricular" && "programId" in extracurricularItem).toBe(false);

    for (const mdId of [undefined, "FAKE-MD"]) {
      const item = { id: `FAKE-ACA-${mdId ?? "NONE"}`, term: "1-1" as const, completed: false, kind: "academic" as const, ...name.value, ...(mdId ? { mdId } : {}) };
      const added = addItem(createPlan(), item);
      expect(added.ok).toBe(true);
      if (!added.ok) throw new Error("검사 실패");
      expect(roadmapSchema.parse(added.roadmap).items).toContainEqual(expect.objectContaining(item));
    }
    const addedExternal = addItem(createPlan(), { id: "FAKE-EXT", term: "1-1", completed: false, kind: "external", ...external.value });
    expect(addedExternal.ok).toBe(true);
    if (!addedExternal.ok) throw new Error("검사 실패");
    expect(roadmapSchema.parse(addedExternal.roadmap).items).toContainEqual(expect.objectContaining({ kind: "external", category: "기타", name: "가짜 교외활동", memo: "가짜 메모" }));
  });
});
