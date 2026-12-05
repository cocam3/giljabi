import { expect, test } from "vitest";
import { loadRules } from "@/lib/data";
import { buildCandidates } from "@/lib/ai/find/candidates";

const data = await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
test("모집중지 트랙과 연결된 역량·과목을 모두 제외한다", () => {
  const { candidates, refMap } = buildCandidates(data);
  expect(candidates.tracks).toHaveLength(2);
  expect([...refMap.tracks.values()].every((row) => row.status === "운영")).toBe(true);
  for (const rows of [refMap.competencies, refMap.courses]) {
    expect([...rows.values()].some((row) => row.track_id === "FAKE-T03")).toBe(false);
  }
});
test("행 순서가 달라도 번호가 같고 입력을 변경하지 않는다", () => {
  const original = structuredClone(data);
  const reversed = { ...data, tracks: [...data.tracks].reverse(), courses: [...data.courses].reverse(), competencies: [...data.competencies].reverse() };
  expect(buildCandidates(reversed)).toEqual(buildCandidates(data));
  expect(data).toEqual(original);
});
test("후보에는 연결 번호와 필요한 필드만 전달한다", () => {
  const { candidates } = buildCandidates(data);
  const json = JSON.stringify(candidates);
  for (const forbidden of ["track_id", "credits", "source", "as_of", "course_code", "FAKE-T01", "https://"]) {
    expect(json).not.toContain(forbidden);
  }
  expect(candidates.competencies[0]).toMatchObject({ ref: "C1", track_ref: "T1", competency: data.competencies[0].competency });
  expect(candidates.courses[0]).toMatchObject({ ref: "K1", track_ref: "T1", year: 1 });
});
