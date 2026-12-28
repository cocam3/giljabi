import { readdir, readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import { MAX_ROADMAP_ITEMS, MAX_ROADMAPS } from "@/lib/roadmap/limits";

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

// 이 파일에서 쓰는 달러 인용 함수 정의만 읽는다. SQL 파서나 실제 권한 검사를 대신하지 않는다.
function functionDefinitions(sql: string) {
  return [...withoutComments(sql).matchAll(new RegExp(
    String.raw`\bcreate\s+(?:or\s+replace\s+)?function\s+(${qualifiedName})\s*\(([^)]*)\)([\s\S]*?)\bas\s+(\$[a-z_0-9]*\$)([\s\S]*?)\4\s*;`, "gi",
  ))].map((match) => ({
    name: normalizeName(match[1]), args: match[2], header: match[3], body: match[5], definition: match[0],
    end: match.index + match[0].length,
  }));
}

function validateDefinerSecurity(sql: string): string[] {
  const source = withoutComments(sql);
  const issues: string[] = [];
  for (const fn of functionDefinitions(source).filter((fn) => /public\.(?:list_public_roadmaps|get_public_roadmap|record_roadmap_import|report_public_roadmap)$/.test(fn.name))) {
    if (!/\bsecurity\s+definer\b/i.test(fn.header)) issues.push(`security definer 누락: ${fn.name}`);
  }
  for (const fn of functionDefinitions(source).filter((fn) => /\bsecurity\s+definer\b/i.test(fn.header))) {
    if (!/\bset\s+search_path\s*=\s*''/i.test(fn.header)) issues.push(`search_path 누락: ${fn.name}`);
    const types = fn.args.split(",").map((arg) => arg.trim().split(/\s+/).at(-1)).join(String.raw`\s*,\s*`);
    const signature = String.raw`${fn.name.replace(".", "\\.")}\s*\(\s*${types}\s*\)`;
    const revoke = source.match(new RegExp(
      String.raw`\brevoke\s+(?:all(?:\s+privileges)?|execute)\s+on\s+function\s+${signature}\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;`, "i",
    ));
    const grants = [...source.matchAll(new RegExp(
      String.raw`\bgrant\s+[^;]*\bon\s+function\s+${signature}\s+to\s+([^;]+);`, "gi",
    ))];
    if (!revoke || (revoke.index ?? 0) < fn.end) issues.push(`실행 권한 회수 누락: ${fn.name}`);
    if (grants.length !== 1 || !/^anon\s*,\s*authenticated$/i.test(grants[0]?.[1].trim() ?? "")
      || !/^grant\s+execute\b/i.test(grants[0]?.[0] ?? "")
      || (grants[0]?.index ?? 0) < (revoke?.index ?? Infinity)) {
      issues.push(`실행 권한 부여 오류: ${fn.name}`);
    }
    if (/\bexecute\b/i.test(fn.body)) issues.push(`동적 SQL 금지: ${fn.name}`);
  }
  return issues;
}

const summaryColumns = ["id", "is_example", "track1_id", "track2_id", "career", "term_count", "import_count"];
const itemColumns = ["term", "kind", "name", "course_code", "track_id", "program_id", "md_id", "category"];

function validatePublicReadColumns(sql: string): string[] {
  const issues: string[] = [];
  for (const name of ["list_public_roadmaps", "get_public_roadmap"]) {
    const fn = functionDefinitions(sql).find((fn) => fn.name === `public.${name}`);
    if (!fn) {
      issues.push(`조회 함수 누락: ${name}`);
      continue;
    }
    const code = fn.body.replace(/'[^']*'/g, " ");
    // owner_id는 비교에만 쓸 수 있다. 항목 이름은 허용하고 로드맵 이름은 허용하지 않는다.
    const comparedOwners = code.replace(/\b\w+\.owner_id\s*(?:=|is\s+(?:not\s+)?distinct\s+from)\s*(?:auth\.uid\(\)|\w+\.owner_id)/gi, " ");
    const itemAlias = code.match(/\bfrom\s+public\.roadmap_items\s+(?:as\s+)?(\w+)/i)?.[1];
    const withoutItemName = itemAlias
      ? comparedOwners.replace(new RegExp(String.raw`\b${itemAlias}\.name\b`, "gi"), " ") : comparedOwners;
    if (/\b(owner_id|memo|done|credits|five_year_plans|name)\b/i.test(withoutItemName)
      || /\b(?:select\s+\*|\w+\.\*|(?:row_to_json|to_jsonb)\s*\()/i.test(code)) {
      issues.push(`비공개 열 반환 금지: ${name}`);
    }
    if (name === "list_public_roadmaps") {
      const columns = fn.header.match(/returns\s+table\s*\(([^)]+)\)/i)?.[1]
        .split(",").map((column) => column.trim().split(/\s+/)[0].toLowerCase());
      if (JSON.stringify(columns) !== JSON.stringify([...summaryColumns, "total_count"])) {
        issues.push(`목록 반환 열 오류: ${name}`);
      }
    } else {
      const keys = [...fn.body.matchAll(/'([^']+)'\s*,/g)].map((match) => match[1]);
      if (JSON.stringify(keys) !== JSON.stringify([...summaryColumns, "show_seasonal", "items", ...itemColumns])) {
        issues.push(`상세 반환 열 오류: ${name}`);
      }
    }
  }
  return issues;
}

function validateReportAccess(sql: string): string[] {
  const source = withoutComments(sql);
  const issues: string[] = [];
  if (/\bcreate\s+policy\b[^;]*\bon\s+public\.roadmap_reports\b/i.test(source)) issues.push("신고 테이블 정책 금지");
  if (!/\brevoke\s+all(?:\s+privileges)?\s+on\s+table\s+public\.roadmap_reports\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i.test(source)) {
    issues.push("신고 테이블 기본 권한 회수 누락");
  }
  if (/\bgrant\b[^;]*\bon\s+(?:table\s+)?public\.roadmap_reports\s+to\s+[^;]*\b(public|anon|authenticated)\b/i.test(source)) {
    issues.push("신고 테이블 직접 권한 금지");
  }
  return issues;
}

function validateProtectedRoadmapGrants(sql: string): string[] {
  const issues: string[] = [];
  for (const grant of withoutComments(sql).matchAll(/\bgrant\s+([^;]+?)\s+on\s+(?:table\s+)?public\.roadmaps\s+to\s+([^;]+);/gi)) {
    if (!/\b(public|anon|authenticated)\b/i.test(grant[2])) continue;
    for (const privilege of grant[1].matchAll(/\b(insert|update|all(?:\s+privileges)?)\b\s*(?:\(([^)]+)\))?/gi)) {
      if (!privilege[2] || /\b(is_example|import_count|is_hidden|owner_id)\b/i.test(privilege[2])) {
        issues.push("관리용 열 학생 쓰기 금지");
      }
    }
  }
  return issues;
}

function roadmapUpdateColumns(sql: string): string[] | undefined {
  const triggers = [...withoutComments(sql).matchAll(/\bcreate\s+trigger\s+roadmaps_updated_at\s+before\s+update(?:\s+of\s+([^;]+?))?\s+on\s+public\.roadmaps\s+for\s+each\s+row\s+execute\s+function\s+public\.set_updated_at\(\)/gi)];
  return triggers.at(-1)?.[1]?.split(",").map((column) => column.trim().toLowerCase());
}

const migrationDirectory = new URL("../../supabase/migrations/", import.meta.url);
const migrationFiles = (await readdir(migrationDirectory)).filter((file) => file.endsWith(".sql")).sort();
const migrationSources = await Promise.all(migrationFiles.map((file) => readFile(new URL(file, migrationDirectory), "utf8")));
const sql = migrationSources.join("\n");
const initSql = migrationSources[migrationFiles.indexOf("20261128000000_init.sql")];
const publicSql = withoutComments(migrationSources[migrationFiles.indexOf("20261219000000_public_roadmaps.sql")]);
const source = withoutComments(sql);
const tables = tableDefinitions(sql);
const policies = [...source.matchAll(/\bcreate\s+policy\b[^;]*;/gi)].map((match) => match[0]);
const ownedTables = ["profiles", "roadmaps", "roadmap_items", "five_year_plans", "non_credit_checks"];
const tableNames = [...ownedTables, "admins", "usage_anon", "usage_flows", "roadmap_reports"];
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
      roadmap_reports: { reason: 7 },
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
      for (const column of ["is_hidden", "import_count", "owner_id", "is_example"]) {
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
    expect(withoutComments(initSql).match(/create\s+function/gi)).toHaveLength(1);
    // 뒤 마이그레이션이 같은 함수를 다시 정의할 수 있어 이름은 한 번만 센다.
    expect([...new Set(functionDefinitions(sql).map((fn) => fn.name))].sort()).toEqual([
      "public.set_updated_at", "public.list_public_roadmaps", "public.get_public_roadmap",
      "public.record_roadmap_import", "public.report_public_roadmap",
      "public.enforce_roadmap_limit", "public.enforce_roadmap_item_limit",
      "public.enforce_non_credit_check_limit", "public.reject_roadmap_item_move",
    ].sort());
    expect(source).toMatch(/new\.updated_at\s*=\s*now\(\)/i);
    expect(source).toMatch(/create\s+unique\s+index\s+\w+\s+on\s+public\.roadmaps\s*\(owner_id\)\s+where\s+is_main\s*=\s*true/i);
  });
});

describe("T-029 1부 공개 로드맵 마이그레이션", () => {
  test("새 파일은 트랜잭션 안에서 예시 열과 이유별 신고 집계만 추가한다", () => {
    expect(migrationFiles).toContain("20261219000000_public_roadmaps.sql");
    const migration = withoutComments(publicSql).trim();
    expect(migration).toMatch(/^begin\s*;/i);
    expect(migration).toMatch(/commit\s*;$/i);
    const exampleColumn = /alter\s+table\s+public\.roadmaps\s+add\s+column\s+is_example\s+bool\s+not\s+null\s+default\s+false\s*;/i;
    expect(migration).toMatch(exampleColumn);
    expect(migration.replace("default false", "default true")).not.toMatch(exampleColumn);
    const reports = tables.find((table) => table.name === "public.roadmap_reports")?.body ?? "";
    const columns = [...reports.matchAll(/(?:^|,)\s*(\w+)\s+(?:uuid|text|int|timestamptz)\b/gi)].map((match) => match[1]);
    expect(columns).toEqual(["roadmap_id", "reason", "report_count", "created_at", "updated_at"]);
    expect(reports).toMatch(/roadmap_id\s+uuid\s+not\s+null\s+references\s+public\.roadmaps\(id\)\s+on\s+delete\s+cascade/i);
    expect(reports).toMatch(/primary\s+key\s*\(roadmap_id,\s*reason\)/i);
    expect(reports).toMatch(/check\s*\(reason\s+in\s*\('privacy',\s*'abuse',\s*'spam',\s*'other'\)\)/i);
    expect(reports).toMatch(/report_count\s+int\s+not\s+null\s+default\s+1\s+check\s*\(report_count\s*>=\s*1\)/i);
    expect(validateTextLengths(publicSql.replace("and char_length(reason) <= 7", "")))
      .toContain("text 길이 상한 누락: public.roadmap_reports.reason");
  });

  test("함수 네 개는 빈 검색 경로를 고정하고 권한 회수 뒤 학생에게만 실행을 허용한다", () => {
    expect(functionDefinitions(publicSql)).toHaveLength(4);
    expect(validateDefinerSecurity(publicSql)).toEqual([]);
    for (const fn of functionDefinitions(publicSql)) {
      const badPath = publicSql.replace(fn.definition, () => fn.definition.replace("set search_path = ''", "set search_path = public"));
      expect(validateDefinerSecurity(badPath)).toContain(`search_path 누락: ${fn.name}`);
      const badDefiner = publicSql.replace(fn.definition, () => fn.definition.replace("security definer", "security invoker"));
      expect(validateDefinerSecurity(badDefiner)).toContain(`security definer 누락: ${fn.name}`);
      const revoke = new RegExp(String.raw`revoke[^;]+on function ${fn.name.replace(".", "\\.")}\([^;]+;`, "i");
      expect(validateDefinerSecurity(publicSql.replace(revoke, ""))).toContain(`실행 권한 회수 누락: ${fn.name}`);
      expect(validateDefinerSecurity(publicSql.replace(revoke, (statement) => statement.replace("public, anon, authenticated", "public"))))
        .toContain(`실행 권한 회수 누락: ${fn.name}`);
    }
    expect(validateDefinerSecurity(publicSql.replace("to anon, authenticated;", "to public, anon, authenticated;")))
      .toContain("실행 권한 부여 오류: public.list_public_roadmaps");
    const fn = functionDefinitions(publicSql)[0];
    expect(validateDefinerSecurity(publicSql.replace(fn.body, `${fn.body} execute 'select 1';`)))
      .toContain("동적 SQL 금지: public.list_public_roadmaps");
  });

  test.each(["owner_id", "memo", "done", "credits", "five_year_plans", "name"])("두 조회 함수는 비공개 %s를 반환하지 않는다", (column) => {
    expect(validatePublicReadColumns(publicSql)).toEqual([]);
    for (const name of ["list_public_roadmaps", "get_public_roadmap"]) {
      const fn = functionDefinitions(publicSql).find((fn) => fn.name === `public.${name}`)!;
      const badBody = fn.body.replace(name === "list_public_roadmaps" ? "f.career" : "'career', r.career",
        name === "list_public_roadmaps" ? `f.${column}` : `'career', r.${column}`);
      expect(validatePublicReadColumns(publicSql.replace(fn.body, badBody))).toContain(`비공개 열 반환 금지: ${name}`);
    }
    expect(validatePublicReadColumns(publicSql.replace("'category', i.category", "'category', i.category, 'id', i.id")))
      .toContain("상세 반환 열 오류: get_public_roadmap");
    expect(validatePublicReadColumns(publicSql.replace("select f.id,", "select f.*,")))
      .toContain("비공개 열 반환 금지: list_public_roadmaps");
  });

  test("신고 테이블은 정책과 직접 접근 권한이 없으며 기본 권한도 회수한다", () => {
    expect(validateReportAccess(sql)).toEqual([]);
    expect(validateReportAccess(`${publicSql} create policy unsafe on public.roadmap_reports for select to authenticated using (report_count > 0);`))
      .toContain("신고 테이블 정책 금지");
    const revoke = /revoke all privileges on table public\.roadmap_reports from public, anon, authenticated;/i;
    expect(validateReportAccess(publicSql.replace(revoke, "-- $&"))).toContain("신고 테이블 기본 권한 회수 누락");
    expect(validateReportAccess(`${publicSql} grant select on public.roadmap_reports to anon;`))
      .toContain("신고 테이블 직접 권한 금지");
  });

  test.each(["is_example", "import_count", "is_hidden"])("학생의 쓰기 권한에 %s가 없다", (column) => {
    expect(validateProtectedRoadmapGrants(sql)).toEqual([]);
    for (const operation of ["insert", "update"]) {
      expect(validateProtectedRoadmapGrants(`${sql} grant ${operation} (${column}) on table public.roadmaps to authenticated;`))
        .toContain("관리용 열 학생 쓰기 금지");
      expect(validateProtectedRoadmapGrants(`${sql} grant ${operation} on table public.roadmaps to anon;`))
        .toContain("관리용 열 학생 쓰기 금지");
    }
    expect(validateProtectedRoadmapGrants(`${sql} grant all privileges on public.roadmaps to public;`))
      .toContain("관리용 열 학생 쓰기 금지");
  });

  test("수정 시각은 학생이 저장하는 일곱 열에서만 갱신한다", () => {
    const columns = ["name", "track1_id", "track2_id", "career", "show_seasonal", "is_main", "is_public"];
    expect(publicSql).toMatch(/drop\s+trigger\s+roadmaps_updated_at\s+on\s+public\.roadmaps\s*;/i);
    expect(roadmapUpdateColumns(sql)).toEqual(columns);
    expect(roadmapUpdateColumns(publicSql.replace("is_main, is_public", "is_main, is_public, import_count"))).not.toEqual(columns);
    expect(roadmapUpdateColumns(publicSql.replace(/before update of[^;]+?on public\.roadmaps/i, "before update on public.roadmaps")))
      .not.toEqual(columns);
  });

  test("조회는 공개·숨김 아님·항목 존재를 확인하고 같은 학기는 한 번만 센다", () => {
    for (const name of ["list_public_roadmaps", "get_public_roadmap"]) {
      const fn = functionDefinitions(publicSql).find((fn) => fn.name === `public.${name}`)!;
      expect(fn.header).toMatch(/\bstable\b/i);
      const visible = /r\.is_public\s*=\s*true\s+and\s+r\.is_hidden\s*=\s*false/i;
      expect(fn.body).toMatch(visible);
      expect(fn.body.replace("r.is_hidden = false", "r.is_hidden = true")).not.toMatch(visible);
      expect(fn.body).toMatch(/(?:terms|contents)\.term_count\s*>\s*0/i);
      expect(fn.body).toMatch(/pg_catalog\.count\(distinct i\.term\)/i);
      expect(fn.body).toMatch(/where i\.roadmap_id = r\.id/i);
    }
    const detail = functionDefinitions(publicSql).find((fn) => fn.name === "public.get_public_roadmap")!;
    expect(detail.body).toMatch(/where r\.id = p_id/i);
    expect(detail.body).toMatch(/order by i\.position, i\.id/i);
  });

  test("목록은 순서 없는 트랙 필터·문자 그대로 검색·전체 수·정렬 뒤 페이지 제한을 적용한다", () => {
    const list = functionDefinitions(publicSql).find((fn) => fn.name === "public.list_public_roadmaps")!.body;
    for (const track of ["a", "b"]) {
      expect(list).toContain(`(nullif(p_track_${track}, '') is null or r.track1_id = p_track_${track} or r.track2_id = p_track_${track})`);
    }
    expect(list).toContain("p_example is null or r.is_example = p_example");
    expect(list).toContain("pg_catalog.strpos(pg_catalog.lower(r.career), pg_catalog.lower(p_career)) > 0");
    expect(list).not.toMatch(/\b(?:like|ilike)\b/i);
    const page = /pg_catalog\.count\(\*\) over \(\) as total_count\s+from filtered as f\s+order by f\.import_count desc, f\.updated_at desc, f\.id asc\s+limit greatest\(1, least\(coalesce\(p_limit, 20\), 50\)\)\s+offset greatest\(0, least\(coalesce\(p_offset, 0\), 10000\)\)/i;
    expect(list).toMatch(page);
    expect(list.replace("over ()", "over (order by f.id)")).not.toMatch(page);
    expect(list.replace("f.import_count desc", "f.import_count asc")).not.toMatch(page);
    expect(list.replace("coalesce(p_limit, 20), 50", "coalesce(p_limit, 20), 500")).not.toMatch(page);
  });

  test("가져오기는 남의 공개 로드맵에 한 문장으로 더하고 신고는 이유별로 원자적으로 더한다", () => {
    const imports = functionDefinitions(publicSql).find((fn) => fn.name === "public.record_roadmap_import")!.body;
    const increment = /update public\.roadmaps as r\s+set import_count = r\.import_count \+ 1\s+where r\.id = p_id and r\.is_public = true and r\.is_hidden = false\s+and r\.owner_id is distinct from auth\.uid\(\);/i;
    expect(imports).toMatch(increment);
    expect(imports.replace("is distinct from", "<>")).not.toMatch(increment);
    expect(imports.match(/;/g)).toHaveLength(1);
    expect(imports).not.toMatch(/\bupdated_at\b/i);
    const reports = functionDefinitions(publicSql).find((fn) => fn.name === "public.report_public_roadmap")!.body;
    const upsert = /on conflict \(roadmap_id, reason\) do update\s+set report_count = reports\.report_count \+ 1/i;
    expect(reports).toMatch(upsert);
    expect(reports.replace("reports.report_count + 1", "1")).not.toMatch(upsert);
    expect(reports).toContain("r.is_public = true and r.is_hidden = false");
    expect(reports).toContain("p_reason in ('privacy', 'abuse', 'spam', 'other')");
    expect(reports).not.toMatch(/\b(owner_id|user_id|is_hidden\s*=\s*true)\b/i);
  });
});

describe("T-043 2부 비공개 전공 학점 트랙 선택", () => {
  test("NULL을 허용하는 선택 열만 추가하고 기존 RLS·권한·함수는 바꾸지 않는다", () => {
    const name = "20261227000000_item_counts_for.sql";
    expect(migrationFiles).toContain(name);
    const migration = withoutComments(migrationSources[migrationFiles.indexOf(name)]).trim();
    expect(migration).toMatch(/^begin\s*;\s*alter\s+table\s+public\.roadmap_items\s+add\s+column\s+counts_for\s+text\s+null\s+check\s*\(counts_for\s+in\s*\('track1',\s*'track2'\)\)\s*;\s*commit\s*;$/i);
    expect(validateMigrationSecurity(migration)).toEqual([]);
    expect(migration).not.toMatch(/\b(policy|grant|revoke|function|disable|owner_id)\b/i);
    expect(publicSql).not.toMatch(/\bcounts_for\b/i);
    const select = policies.find((policy) => /on\s+public\.roadmap_items\s+for\s+select\b/i.test(policy));
    expect(select).toMatch(new RegExp(String.raw`using\s*\(\s*${ownerCheck}\s*\)`, "i"));
  });
});

describe("저장 상한·도배 막기·목록 속도 마이그레이션", () => {
  const read = (name: string) => withoutComments(migrationSources[migrationFiles.indexOf(name)] ?? "").trim();
  const limits = read("20261228000000_write_limits.sql");
  const speed = read("20261228010000_public_list_speed.sql");
  const body = (migration: string, name: string) =>
    functionDefinitions(migration).find((fn) => fn.name === `public.${name}`)?.body ?? "";

  test("두 파일은 트랜잭션 안에서 돌고 정책·RLS를 바꾸지 않으며 함수 권한은 전과 같다", () => {
    for (const migration of [limits, speed]) {
      expect(migration).toMatch(/^begin\s*;[\s\S]*commit\s*;$/i);
      expect(validateMigrationSecurity(migration)).toEqual([]);
      expect(validateDefinerSecurity(migration)).toEqual([]);
      expect(validateProtectedRoadmapGrants(migration)).toEqual([]);
      expect(migration).not.toMatch(/\b(?:create|drop|alter)\s+policy\b|\bgrant\b[^;]*\bon\s+table\b/i);
    }
  });

  test("DB 상한은 앱 상한과 맞고 항목은 저장 중 잠깐 두 배까지 허용한다", () => {
    expect(body(limits, "enforce_roadmap_limit")).toContain(`count(*) > ${MAX_ROADMAPS}\n`);
    expect(body(limits, "enforce_roadmap_item_limit")).toContain(`count(*) > ${MAX_ROADMAP_ITEMS * 2}\n`);
    for (const [table, fn] of [
      ["roadmaps", "enforce_roadmap_limit"], ["roadmap_items", "enforce_roadmap_item_limit"],
      ["non_credit_checks", "enforce_non_credit_check_limit"],
    ]) {
      expect(body(limits, fn)).toContain("pg_advisory_xact_lock");
      expect(limits).toMatch(new RegExp(String.raw`after insert on public\.${table}\s+referencing new table as inserted\s+for each statement execute function public\.${fn}\(\)`, "i"));
    }
    expect(limits).toMatch(/before update of roadmap_id on public\.roadmap_items\s+for each row when \(old\.roadmap_id is distinct from new\.roadmap_id\)/i);
  });

  test("가져간 수와 신고는 로드맵마다 하루 상한이 있고 누가 했는지 남기지 않는다", () => {
    const imports = body(limits, "record_roadmap_import");
    expect(imports).toMatch(/r\.is_public = true and r\.is_hidden = false\s+and r\.owner_id is distinct from auth\.uid\(\)/i);
    expect(imports).toMatch(/r\.import_day_count < 30/i);
    expect(imports.match(/;/g)).toHaveLength(1);
    const reports = body(limits, "report_public_roadmap");
    expect(reports).toMatch(/r\.is_public = true and r\.is_hidden = false/i);
    expect(reports).toMatch(/reports\.report_day_count < 10/i);
    expect(reports).not.toMatch(/\b(owner_id|user_id|uid)\b/i);
  });

  test("목록 함수는 조건·정렬·전체 수·반환 열이 전과 같고 고른 줄의 학기만 센다", () => {
    const list = body(speed, "list_public_roadmaps");
    const previous = body(publicSql, "list_public_roadmaps");
    const columns = (migration: string) => functionDefinitions(migration)
      .find((fn) => fn.name === "public.list_public_roadmaps")?.header.match(/returns\s+table\s*\([^)]+\)/i)?.[0];
    expect(columns(speed)).toBe(columns(publicSql));
    for (const condition of previous.match(/\band \([^\n]+/g) ?? []) expect(list).toContain(condition);
    expect(list).toMatch(/r\.is_public = true and r\.is_hidden = false\s+and exists \(select 1 from public\.roadmap_items as i where i\.roadmap_id = r\.id\)/i);
    expect(list).toMatch(/count\(\*\) over \(\) as total_count\s+from filtered as f\s+order by f\.import_count desc, f\.updated_at desc, f\.id asc\s+limit greatest\(1, least\(coalesce\(p_limit, 20\), 50\)\)\s+offset greatest\(0, least\(coalesce\(p_offset, 0\), 10000\)\)/i);
    expect(list).toMatch(/count\(distinct i\.term\) from public\.roadmap_items as i where i\.roadmap_id = p\.id/i);
    expect(list).not.toMatch(/\b(owner_id|memo|done|credits|name)\b|\w+\.\*/i);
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
