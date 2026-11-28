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
        "name", "track1_id", "track2_id", "career", "is_main", "is_public",
      ]);
      for (const column of ["is_hidden", "import_count", "owner_id"]) {
        expect(columns).not.toContain(column);
      }
      expect(grant?.index).toBeGreaterThan(revoke?.index ?? Infinity);
    }
    const body = tables.find((table) => table.name === "public.roadmaps")?.body;
    expect(body).toMatch(/\bowner_id\s+uuid\s+not\s+null\s+default\s+auth\.uid\(\)/i);
  });

  test.each(["insert", "update"])("항목 %s는 남의 로드맵으로 연결할 수 없다", (operation) => {
    const policy = policies.find((value) => new RegExp(String.raw`on\s+public\.roadmap_items\s+for\s+${operation}\b`, "i").test(value));
    expect(policy).toMatch(new RegExp(String.raw`with\s+check\s*\(\s*${ownerCheck}\s+and\s+exists\s*\(\s*select\s+1\s+from\s+public\.roadmaps\s+r\s+where\s+r\.id\s*=\s*roadmap_id\s+and\s+r\.${ownerCheck}\s*\)\s*\)`, "i"));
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
