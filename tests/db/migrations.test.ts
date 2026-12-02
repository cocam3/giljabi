import { readdir, readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";

// 이 마이그레이션에서 쓰는 DDL을 문자열로 검사한다. SQL 실행·DB 권한 검증은 하지 않는다.
const identifier = String.raw`(?:"[a-z_][a-z0-9_]*"|[a-z_][a-z0-9_]*)`;
const qualifiedName = String.raw`${identifier}(?:\s*\.\s*${identifier})?`;

function withoutComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\r\n]*/g, " ");
}

function normalizeName(name: string): string {
  const normalized = name.replace(/"|\s/g, "").toLowerCase();
  return normalized.includes(".") ? normalized : `public.${normalized}`;
}

function tableDefinitions(sql: string) {
  const pattern = new RegExp(
    String.raw`\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(${qualifiedName})\s*\(([\s\S]*?)\)\s*;`,
    "gi",
  );
  return [...withoutComments(sql).matchAll(pattern)].map((match) => ({
    name: normalizeName(match[1]), body: match[2], end: match.index + match[0].length,
  }));
}

function validateTextLengths(sql: string): string[] {
  const issues: string[] = [];
  for (const table of tableDefinitions(sql)) {
    const columns = [...table.body.matchAll(new RegExp(String.raw`(?:^|,)\s*(${identifier})\s+text\b`, "gi"))];
    // 현재 DDL의 단순한 CHECK만 인정한다. 주석·다른 열의 제한·OR로 우회하는 식은 상한으로 보지 않는다.
    const bounded = new Set([...table.body.matchAll(new RegExp(
      String.raw`\bcheck\s*\(\s*(?:char_length\s*\(\s*${identifier}\s*\)\s*>=\s*\d+\s+and\s+)?char_length\s*\(\s*(${identifier})\s*\)\s*<=\s*[1-9]\d*\s*\)`,
      "gi",
    ))].map((match) => match[1].replaceAll('"', "").toLowerCase()));
    for (const column of columns) {
      const name = column[1].replaceAll('"', "").toLowerCase();
      if (!bounded.has(name)) issues.push(`text 길이 상한 누락: ${table.name}.${name}`);
    }
  }
  return issues;
}

function validateMigrationSecurity(sql: string): string[] {
  const source = withoutComments(sql);
  const issues: string[] = [];
  const enabled = new Set([...source.matchAll(new RegExp(
    String.raw`\balter\s+table\s+(${qualifiedName})\s+enable\s+row\s+level\s+security\s*;`,
    "gi",
  ))].map((match) => normalizeName(match[1])));

  for (const table of tableDefinitions(source)) {
    if (!enabled.has(table.name)) issues.push(`RLS 누락: ${table.name}`);
    if (table.name === "public.usage_flows" && /\bauth\s*\.\s*users\b/i.test(table.body.replaceAll('"', ""))) {
      issues.push("usage_flows 계정 참조 금지");
    }
  }
  if (/\bdisable\s+row\s+level\s+security\b/i.test(source)) issues.push("RLS 해제 금지");
  if (/\b(email|student_id|phone|real_name)\b/i.test(source)) issues.push("개인정보 열 금지");
  if (/\b(?:using|with\s+check)\s*\(\s*true\s*\)/i.test(source)) issues.push("모두 허용 정책 금지");

  for (const policy of source.matchAll(/\bcreate\s+policy\b[^;]*;/gi)) {
    const roles = policy[0].match(/\bto\s+([\s\S]*?)(?=\busing\b|\bwith\s+check\b|;)/i)?.[1];
    if (roles && /\banon\b/i.test(roles)) issues.push("anon 정책 금지");
  }
  // 별도 ALTER TABLE로 추가한 계정 FK도 놓치지 않는다.
  for (const statement of source.matchAll(/\balter\s+table\b[^;]*;/gi)) {
    const normalized = statement[0].replaceAll('"', "");
    if (/\busage_flows\b/i.test(normalized) && /\bauth\s*\.\s*users\b/i.test(normalized)) {
      issues.push("usage_flows 계정 참조 금지");
    }
  }
  return issues;
}

const migrationDirectory = new URL("../../supabase/migrations/", import.meta.url);
const migrationFiles = (await readdir(migrationDirectory)).filter((file) => file.endsWith(".sql")).sort();
const sql = (await Promise.all(migrationFiles.map((file) => readFile(new URL(file, migrationDirectory), "utf8")))).join("\n");
const source = withoutComments(sql);
const tables = tableDefinitions(sql);
const policies = [...source.matchAll(/\bcreate\s+policy\b[^;]*;/gi)].map((match) => match[0]);
const ownedTables = ["profiles", "roadmaps", "roadmap_items", "five_year_plans", "non_credit_checks"];
const tableNames = [...ownedTables, "admins", "usage_anon", "usage_flows"];
const ownerCheck = String.raw`owner_id\s*=\s*\(\s*select\s+auth\.uid\(\)\s*\)`;

describe("Supabase 마이그레이션 보안", () => {
  test("SQL 파일을 읽어 모든 테이블의 RLS·금지 열·정책·가명 ID 분리를 검사한다", () => {
    expect(migrationFiles).toContain("20261128000000_init.sql");
    expect(validateMigrationSecurity(sql)).toEqual([]);
    expect(tables.map((table) => table.name).sort()).toEqual(tableNames.map((name) => `public.${name}`).sort());
  });

  test("각 CREATE TABLE 바로 다음 문장에서 RLS를 켠다", () => {
    for (const table of tables) {
      const nextStatement = source.slice(table.end).split(";")[0].trim().toLowerCase();
      expect(nextStatement).toBe(`alter table ${table.name} enable row level security`);
    }
  });

  test("사용 기록을 포함한 모든 text 열에 CHECK 길이 상한이 있다", () => {
    expect(validateTextLengths(sql)).toEqual([]);
  });

  test("text 상한과 비어 있으면 안 되는 ID·이름의 하한이 입력 기준과 같다", () => {
    const limits: Record<string, Record<string, number>> = {
      profiles: { division: 2 },
      roadmaps: { name: 40, track1_id: 64, track2_id: 64, career: 100 },
      roadmap_items: { term: 3, kind: 15, course_code: 32, track_id: 64, program_id: 64, md_id: 64, category: 4, name: 100, memo: 200 },
      non_credit_checks: { requirement_id: 64 },
      usage_anon: { screen: 64 },
      usage_flows: { screen: 64, prev_screen: 64 },
    };
    for (const [name, columns] of Object.entries(limits)) {
      const body = tables.find((table) => table.name === `public.${name}`)?.body;
      for (const [column, limit] of Object.entries(columns)) {
        expect(body).toMatch(new RegExp(String.raw`char_length\(${column}\)\s*<=\s*${limit}\b`, "i"));
        if (["name", "course_code", "screen", "prev_screen"].includes(column) || column.endsWith("_id")) {
          expect(body).toMatch(new RegExp(String.raw`check\s*\(char_length\(${column}\)\s*>=\s*1\s+and\s+char_length\(${column}\)\s*<=\s*${limit}\)`, "i"));
        }
      }
    }
  });

  test("기본 정보와 계절 학기 설정이 T-004 형식과 같다", () => {
    const profile = tables.find((table) => table.name === "public.profiles")?.body;
    expect(profile).toMatch(/entry_year\s+smallint\s+not\s+null\s+check\s*\(entry_year\s+between\s+1000\s+and\s+9999\)/i);
    expect(profile).toMatch(/grade\s+smallint\s+not\s+null\s+check\s*\(grade\s+between\s+1\s+and\s+4\)/i);
    expect(profile).toMatch(/check\s*\(division\s+in\s*\('주간',\s*'야간'\)\)/i);
    expect(profile).toMatch(/semester\s+smallint\s+not\s+null\s+check\s*\(semester\s+in\s*\(1,\s*2\)\)/i);
    const roadmap = tables.find((table) => table.name === "public.roadmaps")?.body;
    expect(roadmap).toMatch(/show_seasonal\s+bool\s+not\s+null\s+default\s+false/i);
  });

  test("항목은 T-004의 5종과 종류별 필수·금지 열을 유지한다", () => {
    const body = tables.find((table) => table.name === "public.roadmap_items")?.body;
    expect(body).toMatch(/kind\s+text\s+not\s+null/i);
    const kinds = body?.match(/check\s*\(kind\s+in\s*\(([^)]+)\)\)/i)?.[1].match(/'[^']+'/g);
    expect(kinds).toEqual(["'course'", "'otherCourse'", "'extracurricular'", "'academic'", "'external'"]);
    expect(body).toMatch(/check\s*\(term\s*~\s*'\^\[1-4\]-\(1\|2\|S\|W\)\$'\)/i);
    for (const column of ["course_code", "track_id", "program_id", "md_id", "category"]) {
      expect(body).toMatch(new RegExp(String.raw`${column}\s+text\s+check\b`, "i"));
    }
    expect(body).toMatch(/name\s+text\s+not\s+null/i);
    expect(body).toMatch(/check\s*\(\s*\(kind = 'course' and course_code is not null and track_id is not null\)\s+or \(kind <> 'course' and course_code is null and track_id is null\)\s*\)/i);
    expect(body).toMatch(/credits\s+numeric\(3,1\)\s+check\s*\(credits\s*>=\s*0\)/i);
    expect(body).toMatch(/check\s*\(\s*\(kind in \('course', 'otherCourse'\) and credits is not null\)\s+or \(kind not in \('course', 'otherCourse'\) and credits is null\)\s*\)/i);
    expect(body).toMatch(/check\s*\(kind = 'extracurricular' or program_id is null\)/i);
    expect(body).toMatch(/check\s*\(kind = 'academic' or md_id is null\)/i);
    expect(body).toMatch(/check\s*\(category in \('어학시험', '자격증', '인턴', '대외활동', '기타'\)\)/i);
    expect(body).toMatch(/check\s*\(\s*\(kind = 'external' and category is not null\)\s+or \(kind <> 'external' and category is null\)\s*\)/i);
  });

  test("5년 계획은 로드맵당 하나이며 크기가 제한된 5칸 JSON 배열이다", () => {
    const body = tables.find((table) => table.name === "public.five_year_plans")?.body;
    expect(body).toMatch(/roadmap_id\s+uuid\s+primary\s+key\s+references\s+public\.roadmaps\(id\)\s+on\s+delete\s+cascade/i);
    expect(body).not.toMatch(/\bbody\s+text|primary\s+key\s*\(owner_id\)/i);
    expect(body).toMatch(/entries\s+jsonb\s+not\s+null\s+check\s*\(jsonb_typeof\(entries\)\s*=\s*'array'\s+and\s+jsonb_array_length\(entries\)\s*=\s*5\s+and\s+octet_length\(entries::text\)\s*<=\s*16000\)/i);
  });

  test.each(ownedTables)("%s의 CRUD 정책은 authenticated 본인 행에만 적용된다", (name) => {
    const ownPolicies = policies.filter((policy) => new RegExp(String.raw`\bon\s+public\.${name}\s`, "i").test(policy));
    expect(ownPolicies).toHaveLength(4);
    for (const operation of ["select", "insert", "update", "delete"]) {
      const policy = ownPolicies.find((value) => new RegExp(`\\bfor\\s+${operation}\\b`, "i").test(value));
      expect(policy).toBeDefined();
      expect(policy).toMatch(new RegExp(String.raw`\bto\s+authenticated\s+(?:using|with\s+check)\b`, "i"));
      if (operation !== "insert") expect(policy).toMatch(new RegExp(String.raw`using\s*\(\s*${ownerCheck}\s*\)`, "i"));
      if (operation === "insert" || operation === "update") {
        expect(policy).toMatch(new RegExp(String.raw`with\s+check\s*\(\s*${ownerCheck}`, "i"));
      }
      expect(policy).not.toMatch(/\bor\b|\bis_public\b|\badmins\b/i);
    }
  });

  test("로드맵 쓰기는 테이블 권한을 회수한 뒤 허용한 열에만 권한을 준다", () => {
    const revoke = source.match(/\brevoke\s+insert\s*,\s*update\s+on\s+table\s+public\.roadmaps\s+from\s+anon\s*,\s*authenticated\s*;/i);
    expect(revoke).not.toBeNull();
    const grants = [...source.matchAll(/\bgrant\b[^;]*\bon\s+(?:table\s+)?public\.roadmaps\b[^;]*;/gi)];
    expect(grants).toHaveLength(2);
    for (const operation of ["insert", "update"]) {
      const grant = grants.find((match) => new RegExp(String.raw`^grant\s+${operation}\b`, "i").test(match[0]));
      expect(grant).toBeDefined();
      const columns = grant?.[0].match(new RegExp(
        String.raw`^grant\s+${operation}\s*\(([^)]+)\)\s+on\s+table\s+public\.roadmaps\s+to\s+authenticated\s*;$`, "i",
      ))?.[1].split(",").map((column) => column.trim().toLowerCase());
      expect(columns).toEqual([
        ...(operation === "insert" ? ["id"] : []),
        "name", "track1_id", "track2_id", "career", "show_seasonal", "is_main", "is_public",
      ]);
      for (const column of ["is_hidden", "import_count", "owner_id"]) {
        expect(columns).not.toContain(column);
      }
      expect(grant?.index).toBeGreaterThan(revoke?.index ?? Infinity);
    }
    const body = tables.find((table) => table.name === "public.roadmaps")?.body;
    expect(body).toMatch(/\bowner_id\s+uuid\s+not\s+null\s+default\s+auth\.uid\(\)/i);
  });

  test.each(["insert", "update"])("항목과 5년 계획의 %s는 남의 로드맵으로 연결할 수 없다", (operation) => {
    for (const name of ["roadmap_items", "five_year_plans"]) {
      const policy = policies.find((value) => new RegExp(String.raw`on\s+public\.${name}\s+for\s+${operation}\b`, "i").test(value));
      expect(policy).toMatch(new RegExp(String.raw`with\s+check\s*\(\s*${ownerCheck}\s+and\s+exists\s*\(\s*select\s+1\s+from\s+public\.roadmaps\s+r\s+where\s+r\.id\s*=\s*roadmap_id\s+and\s+r\.${ownerCheck}\s*\)\s*\)`, "i"));
    }
  });

  test("관리자 여부는 자기 행만 읽으며 사용 기록에는 정책이 없다", () => {
    expect(policies).toHaveLength(21);
    const adminPolicies = policies.filter((policy) => /\bon\s+public\.admins\s/i.test(policy));
    expect(adminPolicies).toHaveLength(1);
    expect(adminPolicies[0]).toMatch(/for\s+select\s+to\s+authenticated\s+using\s*\(user_id\s*=\s*\(select\s+auth\.uid\(\)\)\)/i);
    expect(policies.some((policy) => /\bon\s+public\.usage_(anon|flows)\s/i.test(policy))).toBe(false);
    for (const name of ["usage_anon", "usage_flows"]) {
      const body = tables.find((table) => table.name === `public.${name}`)?.body;
      expect(body).toBeDefined();
      expect(body).not.toMatch(/\b(owner_id|user_id|account_id)\b|\bauth\.users\b/i);
    }
  });

  test("계정 삭제 연결, 수정 시각 갱신과 대표 로드맵 중복 방지가 있다", () => {
    for (const name of ownedTables) {
      const body = tables.find((table) => table.name === `public.${name}`)?.body;
      expect(body).toMatch(/owner_id\s+uuid\s+not\s+null\s+default\s+auth\.uid\(\)\s+references\s+auth\.users\(id\)\s+on\s+delete\s+cascade/i);
    }
    for (const table of tables) {
      for (const column of ["created_at", "updated_at"]) {
        expect(table.body).toMatch(new RegExp(`${column}\\s+timestamptz\\s+not\\s+null\\s+default\\s+now\\(\\)`, "i"));
      }
      expect(source).toMatch(new RegExp(String.raw`create\s+trigger\s+\w+\s+before\s+update\s+on\s+${table.name.replace(".", "\\.")}\s+for\s+each\s+row\s+execute\s+function\s+public\.set_updated_at\(\)`, "i"));
    }
    expect(source.match(/create\s+function/gi)).toHaveLength(1);
    expect(source).toMatch(/new\.updated_at\s*=\s*now\(\)/i);
    expect(source).toMatch(/create\s+unique\s+index\s+\w+\s+on\s+public\.roadmaps\s*\(owner_id\)\s+where\s+is_main\s*=\s*true/i);
  });
});

describe("SQL 검사 함수의 정상·실패 사례 (가짜 SQL)", () => {
  const safeSql = `
    CREATE TABLE "public"."fake" (id uuid);
    ALTER TABLE "public"."fake" ENABLE ROW LEVEL SECURITY;
  `;

  test("text 열은 실제 CHECK 상한이 있어야 하고 모든 열·테이블을 검사한다", () => {
    const boundedSql = `
      CREATE TABLE "public"."fake" (
        "Name" TEXT CHECK (char_length("Name") >= 1 AND char_length("Name") <= 100),
        screen text CHECK (char_length(screen) <= 64)
      );
      create table public.other (memo text check (char_length(memo) <= 200));
    `;
    expect(validateTextLengths(boundedSql)).toEqual([]);
    expect(validateTextLengths(boundedSql.replace('AND char_length("Name") <= 100', "")))
      .toEqual(["text 길이 상한 누락: public.fake.name"]);
    expect(validateTextLengths(boundedSql.replace("CHECK (char_length(screen) <= 64)", "")))
      .toEqual(["text 길이 상한 누락: public.fake.screen"]);
    expect(validateTextLengths(boundedSql.replace("check (char_length(memo) <= 200)", "")))
      .toEqual(["text 길이 상한 누락: public.other.memo"]);
    expect(validateTextLengths("create table public.fake (screen text /* check (char_length(screen) <= 64) */);"))
      .toEqual(["text 길이 상한 누락: public.fake.screen"]);
    expect(validateTextLengths("create table public.fake (screen text check (char_length(screen) <= 64 or true));"))
      .toEqual(["text 길이 상한 누락: public.fake.screen"]);
  });

  test("대문자·따옴표 이름을 읽고 주석의 가짜 RLS는 무시한다", () => {
    expect(validateMigrationSecurity(safeSql)).toEqual([]);
    expect(validateMigrationSecurity(`
      create table public.fake (id uuid);
      -- alter table public.fake enable row level security;
      /* alter table public.fake enable row level security; */
    `)).toContain("RLS 누락: public.fake");
  });

  test("테이블이 여러 개일 때 하나라도 RLS가 없으면 실패한다", () => {
    expect(validateMigrationSecurity(`${safeSql} create table public.other (id uuid);`))
      .toContain("RLS 누락: public.other");
  });

  test.each(["EMAIL", "student_id", '"Phone"', "real_name"])("금지 열 %s가 있으면 실패한다", (column) => {
    expect(validateMigrationSecurity(safeSql.replace("id uuid", `${column} text`))).toContain("개인정보 열 금지");
  });

  test.each(["USING ( TRUE )", "WITH CHECK (true)"])("%s 모두 허용 정책을 거부한다", (clause) => {
    expect(validateMigrationSecurity(`${safeSql} create policy unsafe on public.fake to authenticated ${clause};`))
      .toContain("모두 허용 정책 금지");
  });

  test.each(["anon", '"ANON"', "authenticated, anon"])("%s 역할 정책을 거부한다", (roles) => {
    expect(validateMigrationSecurity(`${safeSql} create policy unsafe on public.fake for select to ${roles} using (id = auth.uid());`))
      .toContain("anon 정책 금지");
  });

  test("RLS를 켰다가 끄는 SQL도 실패한다", () => {
    expect(validateMigrationSecurity(`${safeSql} alter table public.fake disable row level security;`)).toContain("RLS 해제 금지");
  });

  test("가명 ID 테이블의 계정 FK를 CREATE와 ALTER 양쪽에서 거부한다", () => {
    const usageSql = safeSql.replaceAll("fake", "usage_flows");
    expect(validateMigrationSecurity(usageSql)).toEqual([]);
    expect(validateMigrationSecurity(usageSql.replace("id uuid", 'id uuid references "auth"."users"(id)')))
      .toContain("usage_flows 계정 참조 금지");
    expect(validateMigrationSecurity(`${usageSql} alter table public.usage_flows add foreign key (id) references auth.users(id);`))
      .toContain("usage_flows 계정 참조 금지");
  });
});
