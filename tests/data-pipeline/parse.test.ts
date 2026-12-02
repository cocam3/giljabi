import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { flattenHtmlTable, parseCurriculum } from "../../scripts/data/parse";

const fixture = (name: string) => readFile(`tests/fixtures/data-pipeline/${name}`, "utf8");

describe("parseCurriculum", () => {
  it("reads categories and expands rowspan without losing the next course", async () => {
    const html = await fixture("curriculum.fake.html");
    const result = parseCurriculum(html, { trackId: "fake-track", url: "https://www.hansung.ac.kr/fake", asOf: "2026-11-27" });
    expect(result.courses.map(({ course_code, year, category, credits }) => ({ course_code, year, category, credits }))).toEqual([
      { course_code: "FAKE101", year: "1", category: "전필", credits: "3" },
      { course_code: "FAKE102", year: "1", category: "전선", credits: "0" },
      { course_code: "FAKE201", year: "2", category: "전기", credits: "2" },
    ]);
    expect(result.courses[0].source).toBe("https://www.hansung.ac.kr/fake");
    expect(result.courses[0].as_of).toBe("2026-11-27");
  });

  it("reports unknown category, malformed credits, image, PDF, HWP and iframe", async () => {
    const result = parseCurriculum(await fixture("curriculum.fake.html"), {
      trackId: "fake-track", url: "https://www.hansung.ac.kr/fake", asOf: "2026-11-27",
    });
    expect(result.manualTodo.map(({ kind }) => kind)).toEqual(["image", "pdf", "hwp", "iframe", "unknown_category", "bad_row"]);
  });

  it("records pages without tables and flattens colspan values", async () => {
    const noTable = parseCurriculum(await fixture("no-table.fake.html"), {
      trackId: "fake-track", url: "https://www.hansung.ac.kr/fake", asOf: "2026-11-27",
    });
    expect(noTable.manualTodo).toContainEqual(expect.objectContaining({ kind: "no_table" }));
    expect(flattenHtmlTable("<table><tr><td colspan='2'>가짜 병합</td></tr></table>")).toContain("가짜 병합,가짜 병합");
  });
});
