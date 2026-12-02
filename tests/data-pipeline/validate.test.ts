import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateDraft } from "../../scripts/data/validate";

const trackHeader = "track_id,name,college,day_night,status,source,as_of\n";
const courseHeader = "track_id,year,semester,category,course_code,course_name,credits,source,as_of\n";
const track = (id: string) => `${id},가짜 트랙,가짜 대학,주간,운영,https://www.hansung.ac.kr/fake,2026-11-27\n`;
const course = (trackId: string, code: string, name: string, credits: string, category = "전선") =>
  `${trackId},1,1,${category},${code},${name},${credits},https://www.hansung.ac.kr/fake,2026-11-27\n`;

describe("data validation", () => {
  it("reports duplicate course codes in one track as errors", async () => {
    const dir = await mkdtemp(join(tmpdir(), "giljabi-validate-"));
    try {
      await writeFile(join(dir, "tracks.csv"), trackHeader + track("fake"));
      await writeFile(join(dir, "courses.csv"), courseHeader + course("fake", "A", "과목 A", "3") + course("fake", "A", "과목 A", "3"));
      const result = await validateDraft({ dir, compare: join(dir, "empty") });
      expect(result.errors).toBe(1);
      expect(result.markdown).toContain("같은 track_id 안에 중복 코드 A");
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("warns for cross-track inconsistencies and reports source lines, totals and changes", async () => {
    const dir = await mkdtemp(join(tmpdir(), "giljabi-validate-"));
    const compare = join(dir, "previous");
    try {
      await mkdir(compare);
      await writeFile(join(dir, "tracks.csv"), trackHeader + track("one") + track("two"));
      await writeFile(join(compare, "courses.csv"), courseHeader + course("one", "A", "변경 과목", "3") + course("one", "OLD", "삭제 과목", "1"));
      await writeFile(join(dir, "courses.csv"), courseHeader + course("one", "A", "변경 과목", "2") + course("one", "ZERO", "0학점 과목", "0")
        + course("two", "SHARED", "트랙 2 이름", "2") + course("one", "SHARED", "트랙 1 이름", "3")
        + "one,1,1,전선,MISSING,출처 누락,1,,\n");
      await writeFile(join(dir, "manual-todo.csv"), "track_id,url,kind,detail\none,https://www.hansung.ac.kr/fake,bad_row,가짜\n");
      const result = await validateDraft({ dir, compare });
      expect(result.warnings).toBe(1);
      expect(result.errors).toBeGreaterThan(0);
      expect(result.markdown).toContain("| courses.csv | 6 | one | source, as_of |");
      expect(result.markdown).toContain("one | 전선 | 5");
      expect(result.markdown).toContain("one | 5");
      expect(result.markdown).toContain("credits: 3 → 2");
      expect(result.markdown).toContain("OLD");
      expect(result.markdown).toContain("ZERO");
      expect(result.markdown).toContain("bad_row | 1");
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("says previous data is unavailable when the comparison directory is empty", async () => {
    const dir = await mkdtemp(join(tmpdir(), "giljabi-validate-"));
    try {
      await writeFile(join(dir, "courses.csv"), courseHeader + course("fake", "A", "가짜 과목", "0"));
      const result = await validateDraft({ dir, compare: join(dir, "empty") });
      expect(result.markdown).toContain("이전 데이터 없음");
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
