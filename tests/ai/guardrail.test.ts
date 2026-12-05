import { expect, test } from "vitest";
import { loadRules } from "@/lib/data";
import { buildCandidates } from "@/lib/ai/find/candidates";
import { applyGuardrail, assertNoLeak } from "@/lib/ai/find/guardrail";
import { CANARY, SYSTEM_RULES } from "@/lib/ai/find/prompt";
import { redact } from "@/lib/ai/find/redact";
import { type AiFindOutput, FindError, notices } from "@/lib/ai/find/schemas";

const data = await loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" });
const source = { jobTitle: redact("SQL 분석").text, jobPosting: redact("가짜 공고\nSQL 설계").text, interests: [] };
const base: AiFindOutput = {
  extracted: [{ label: "분석", quote: "SQL" }],
  recommendations: [{ track_ref: "T1", fit: "높음", matches: [{ extracted_index: 0, competency_ref: "C1" }], course_refs: ["K1"] }],
};
const run = (output: AiFindOutput) => applyGuardrail(output, buildCandidates(data).refMap, source);

test("목록 밖 T99는 버린다", () => {
  const output = structuredClone(base); output.recommendations[0].track_ref = "T99";
  expect(run(output).dropped.track).toBe(1);
  expect(run(output).response.recommendations).toEqual([]);
});
test("목록 밖·다른 트랙 과목은 버리고 올바른 과목만 남긴다", () => {
  const output = structuredClone(base); output.recommendations[0].course_refs = ["K2", "K99", "K1"];
  expect(run(output).dropped.course).toBe(2);
  expect(run(output).response.recommendations[0].courses.map((row) => row.course_code)).toEqual(["FAKE101"]);
});
test("없는 인용과 그 인용을 참조하는 match·추천을 버린다", () => {
  const output = structuredClone(base); output.extracted[0].quote = "지어낸 인용";
  expect(run(output).dropped).toMatchObject({ quote: 1, match: 1, noMatches: 1 });
  expect(run(output).response.notices).toContain(notices.empty);
});
test("앞뒤 공백·CRLF 차이를 허용하지만 내부 단어를 바꾸거나 필드 사이를 인용할 수 없다", () => {
  const output = structuredClone(base); output.extracted[0].quote = " 가짜 공고\r\nSQL 설계 ";
  expect(run(output).response.extracted).toHaveLength(1);
  for (const quote of ["가짜 공고 SQL 설계", "분석가짜 공고", "분석\n가짜 공고"]) {
    output.extracted[0].quote = quote;
    expect(run(output).dropped.quote).toBe(1);
  }
});
test.each(["https://evil.example", "www.evil.com", "<script>", "Naver.com", "jobs.example.co.kr"])("위험한 label %s를 버린다", (label) => {
  const output = structuredClone(base); output.extracted[0].label = label;
  expect(run(output).dropped.label).toBe(1);
  expect(run(output).response.extracted).toEqual([]);
});

test.each(["ASP.NET 개발", "Socket.IO", "Node.js", "ASP.NET/MVC"])("기술 이름 label %s는 남긴다", (label) => {
  const output = structuredClone(base); output.extracted[0].label = label;
  expect(run(output).dropped.label).toBe(0);
  expect(run(output).response.extracted).toEqual(output.extracted);
});

test.each(["https://evil.example/login", "FTP://evil.example", "www.evil.com", "evil.net", "evil.org", "evil.io", "evil.kr"])(
  "원문에 있어도 URL이 든 인용 %s와 연결된 match·추천을 버린다", (url) => {
    const quote = `SQL 분석 ${url}`;
    const output = structuredClone(base);
    output.extracted[0].quote = quote;
    const { response, dropped } = applyGuardrail(output, buildCandidates(data).refMap, {
      ...source, jobPosting: redact(quote).text,
    });
    expect(dropped).toMatchObject({ quote: 1, label: 0, match: 1, noMatches: 1 });
    expect(response.extracted).toEqual([]);
    expect(response.recommendations).toEqual([]);
    expect(JSON.stringify(response)).not.toContain(url);
  },
);

test.each([
  "ASP.NET Core 경험", "Socket.IO 실시간 통신", ".NET 개발", "Node.js·Next.js", "Vue.js",
  "ASP.NET/apply", "ASP.NET/MVC 경험", "C#, ASP.NET/C# 개발", "Socket.IO/WebSocket",
  "ML.NET/모델 개발", "ADO.NET/C# 개발",
])(
  "기술 이름이 든 인용 %s와 연결된 추천을 보존한다", (quote) => {
    const output = structuredClone(base);
    output.extracted[0].quote = quote;
    const { response, dropped } = applyGuardrail(output, buildCandidates(data).refMap, {
      ...source, jobPosting: redact(quote).text,
    });
    expect(dropped).toMatchObject({ quote: 0, match: 0, noMatches: 0 });
    expect(response.extracted).toEqual(output.extracted);
    expect(response.recommendations).toHaveLength(1);
    expect(response.recommendations[0].reasons[0].posting_quote).toBe(quote);
  },
);

test.each([
  "https://jobs.example.com 지원", "www.example.com", "example.com 에서 지원",
  "jobs.example.co.kr", "naver.com/recruit", "careers.hansung.ac.kr",
  "EXAMPLE.COM/apply", "Example.com:8080", "Example.COM?apply=1", "Example.COM#apply",
  "JOBS.EXAMPLE.COM", "foo.co.kr", "Socket.IO:8080", "Naver.COM/recruit",
  "Example.ORG/apply", "Naver.KR/recruit", "Example.EXAMPLE/apply",
  "ASP.NET:8080", "ASP.NET?apply=1", "ASP.NET#apply", "Socket.IO?apply=1", "Socket.IO#apply",
  "jobs.ASP.NET/MVC", "socket.io/WebSocket", "Draw.io/diagram",
  "Naver.com 에서 지원", "Example.com", "Node.io",
])("도메인 구조가 있는 인용 %s와 연결된 match·추천을 버린다", (quote) => {
  const output = structuredClone(base);
  output.extracted[0].quote = quote;
  const { response, dropped } = applyGuardrail(output, buildCandidates(data).refMap, {
    ...source, jobPosting: redact(quote).text,
  });
  expect(dropped).toMatchObject({ quote: 1, label: 0, match: 1, noMatches: 1 });
  expect(response.extracted).toEqual([]);
  expect(response.recommendations).toEqual([]);
  expect(JSON.stringify(response)).not.toContain(quote);
});

test("URL 인용 제거 뒤에도 원래 extracted_index로 안전한 인용을 연결한다", () => {
  const output = structuredClone(base);
  const url = "https://evil.example/login";
  output.extracted = [{ label: "링크", quote: url }, { label: "분석", quote: "SQL" }];
  output.recommendations[0].matches.push({ extracted_index: 1, competency_ref: "C1" });
  const { response, dropped } = applyGuardrail(output, buildCandidates(data).refMap, {
    ...source, jobPosting: redact(`SQL ${url}`).text,
  });
  expect(dropped).toMatchObject({ quote: 1, match: 1, noMatches: 0 });
  expect(response.extracted).toEqual([{ label: "분석", quote: "SQL" }]);
  expect(response.recommendations[0].reasons).toHaveLength(1);
  expect(response.recommendations[0].reasons[0].posting_quote).toBe("SQL");
  expect(JSON.stringify(response)).not.toContain(url);
});

test("URL이 없는 인용의 일반 괄호는 보존한다", () => {
  const quote = "C++ <3년 경력>";
  const output = structuredClone(base);
  output.extracted[0].quote = quote;
  const { response, dropped } = applyGuardrail(output, buildCandidates(data).refMap, {
    ...source, jobTitle: redact(quote).text,
  });
  expect(dropped.quote).toBe(0);
  expect(response.extracted[0].quote).toBe(quote);
  expect(response.recommendations[0].reasons[0].posting_quote).toBe(quote);
});
test("중복 트랙은 첫 추천만 남긴다", () => {
  const output = structuredClone(base); output.recommendations.push({ ...output.recommendations[0], fit: "보통" });
  expect(run(output).dropped.duplicate).toBe(1);
  expect(run(output).response.recommendations).toHaveLength(1);
  expect(run(output).response.recommendations[0].fit).toBe("높음");
});
test("다른 트랙·목록 밖 역량·없는 extracted_index는 match에서 버린다", () => {
  for (const match of [{ extracted_index: 0, competency_ref: "C2" }, { extracted_index: 0, competency_ref: "C99" }, { extracted_index: 8, competency_ref: "C1" }]) {
    const output = structuredClone(base); output.recommendations[0].matches = [match];
    expect(run(output).dropped).toMatchObject({ match: 1, noMatches: 1 });
  }
});
test("필터링 전 extracted_index가 다른 생존 인용으로 바뀌지 않는다", () => {
  const output = structuredClone(base);
  output.extracted = [{ label: "가짜", quote: "없는 인용" }, { label: "분석", quote: "SQL" }];
  expect(run(output).response.recommendations).toEqual([]);
  output.recommendations[0].matches[0].extracted_index = 1;
  expect(run(output).response.recommendations).toHaveLength(1);
});
test("출력 어디서든 카나리아·시스템 규칙이 발견되면 전체 실패한다", () => {
  for (const value of [CANARY, SYSTEM_RULES[0], { extra: { hidden: CANARY } }]) {
    expect(() => assertNoLeak(value)).toThrow(FindError);
    try { assertNoLeak(value); } catch (error) { expect(error).toMatchObject({ status: 502, code: "leak" }); }
  }
  const output = structuredClone(base); output.extracted[0].quote = CANARY;
  expect(() => run(output)).toThrow(FindError);
});
test("이름·학점·출처와 가장 오래된 기준일은 사용한 데이터 행에서만 채운다", () => {
  const changed = structuredClone(data);
  changed.tracks[0].as_of = "2002-01-01";
  changed.competencies[0].as_of = "2001-01-01";
  changed.courses[0].source = "https://example.com/fake-course";
  changed.courses[0].as_of = "1999-01-01";
  const { response } = applyGuardrail(base, buildCandidates(changed).refMap, source);
  expect(response.recommendations[0]).toMatchObject({
    track_name: changed.tracks[0].name, as_of: "1999-01-01", sources: ["https://example.com/fake", "https://example.com/fake-course"],
    courses: [{ course_name: changed.courses[0].course_name, credits: changed.courses[0].credits }],
  });
});
