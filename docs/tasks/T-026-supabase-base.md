# 작업지시서 T-026: Supabase 기반 (테이블·RLS, 구글 로그인 연결)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 크기가 커서 **1부(DB)·2부(로그인 연결) 두 PR**로 나눈다. 1부를 먼저 올리고, 2부는 1부 브랜치 위에서 이어 간다.

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔이 맡김)
- 확인: 2junewoo (리뷰 순환: 임솔 → 2junewoo), **kyu0lee (`supabase/` Code Owner 승인)**
- 브랜치: 1부 `feat/T-026-supabase-db`, 2부 `feat/T-026-supabase-auth`
- 선행 작업: T-025 (merge됨). 다음 작업: T-028(서버 저장), T-029(공개 로드맵), T-033(사용 기록), T-034(관리자 화면)

## 목표 (한두 문장)
학생이 구글로 로그인하면 자기 데이터만 읽고 쓸 수 있는 서버 자리(테이블·RLS)와 로그인 흐름을 만든다. 화면은 만들지 않는다. 로그인 버튼(S01)·서버 저장(T-028)·공개 로드맵(T-029)·사용 기록 수집(T-033)·관리자 화면(T-034)이 이 위에 붙는다.

## 배경
- 2026-11-25 결정 12: Supabase(DB + 로그인 + RLS), 구글 로그인, 로그인 없이 체험 모드 유지 (`docs/SCREENS.md` 2장).
- 저장 항목·공개 범위는 `docs/SCREENS.md` 7장, 사용 기록은 8장, 개인정보 규칙은 `AGENTS.md` 4-3이 원본이다. 이 지시서는 그것을 테이블로 옮긴다.
- Supabase 프로젝트 만들기·구글 OAuth 설정·키 넣기는 **사람(임솔)** 이 한다. Codex는 실제 프로젝트 없이도 `npm run build` 와 테스트가 통과하는 코드를 만든다. CI에는 Supabase 환경변수가 없다.
- 이 Next.js는 16 버전이다. **Middleware는 `proxy.ts` 로 이름이 바뀌었다.** 코드를 쓰기 전에 `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`, `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`, `.../15-route-handlers.md` 를 읽는다. `cookies()` 는 비동기다. `next.config.ts` 에 `cacheComponents` 가 켜져 있다.

## 패키지 (임솔 승인, 2026-11-28)
- `@supabase/supabase-js` **2.119.0**, `@supabase/ssr` **0.12.7** (정확한 버전 고정, 둘 다 배포 2주 이상 지난 버전)
- 1부 PR에서 Claude가 `npm install` 로 넣어 둔다. Codex는 다른 패키지를 추가하지 않는다. Supabase CLI도 넣지 않는다(마이그레이션은 대시보드 SQL 편집기로 적용).

---

## 1부: 테이블·RLS 마이그레이션 (`feat/T-026-supabase-db`)

### 해야 할 일
1. `supabase/migrations/20261128000000_init.sql` 하나에 아래 테이블을 만든다. 모든 테이블은 `public` 스키마.
   - 모든 `create table` 바로 뒤에 `alter table ... enable row level security;`
   - 사람과 잇는 열은 `owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade` (계정을 지우면 데이터도 지워진다. S01 [내 계정 데이터 모두 지우기])
   - `created_at`·`updated_at timestamptz not null default now()`, `updated_at` 은 트리거 함수 하나로 갱신

   | 테이블 | 열 (SCREENS 7장 기준) | 비고 |
   |---|---|---|
   | `profiles` | `owner_id` (기본키), `entry_year smallint`, `division text` (`'day'`·`'night'`), `grade smallint`, `semester smallint` (1·2) | 기본 정보. 이름·학번·이메일 열 없음 |
   | `roadmaps` | `id uuid` 기본키, `owner_id`, `name text`(50자 이하), `track1_id text`, `track2_id text null`(미정), `career text`(100자 이하), `is_main bool`, `is_public bool`, `is_hidden bool`(관리자 숨김), `import_count int` | 사용자당 `is_main = true` 는 하나만 (부분 유니크 인덱스). 트랙 ID는 `data/rules` 에 있으므로 FK 없이 앱에서 대조 |
   | `roadmap_items` | `id uuid`, `roadmap_id` (→ `roadmaps` on delete cascade), `owner_id`, `term text`, `kind text`, `course_code text null`, `name text`, `credits numeric(3,1) null`, `done bool`, `memo text`(500자 이하), `position int` | `kind` 는 `'course'`·`'extracurricular'`·`'academic'`·`'external'` (교과·비교과·학사제도·교외활동). `term` 형식은 아래 '학기 칸 키' |
   | `five_year_plans` | `owner_id` (기본키), `body text`(5000자 이하) | 졸업 후 5년 계획. **로드맵과 다른 테이블**에 두어 공개 기능이 실수로 읽지 못하게 한다 |
   | `non_credit_checks` | `owner_id`, `requirement_id text`, `done bool`, 기본키 (`owner_id`, `requirement_id`) | 비학점 요건 체크 |
   | `admins` | `user_id uuid` 기본키 (→ `auth.users` on delete cascade) | 관리자 계정. 행은 사람이 SQL 편집기로 넣는다 |
   | `usage_anon` | `id bigint generated always as identity`, `screen text`, `hour timestamptz` (정시만: `check (hour = date_trunc('hour', hour))`) | 익명 집계 자리. 사람과 잇는 열 없음 |
   | `usage_flows` | `id bigint identity`, `pseudo_id uuid`, `screen text`, `prev_screen text null`, `entered_at timestamptz`, `left_at timestamptz null` | 가명 ID 흐름 자리. `auth.users` 와 잇는 열·FK **없음** |

   - **학기 칸 키**: `'1-1'` ~ `'4-2'` 와 계절 `'1-S'`(여름)·`'1-W'`(겨울) ~ `'4-W'`. `check (term ~ '^[1-4]-(1|2|S|W)$')`. T-004(로드맵 형식)가 먼저 merge되어 다른 키를 쓰면 **멈추고 보고**한다. 맞추는 것은 T-028에서 한다.
   - **2026-11-29 리뷰 반영 (PR #25)**: 위 표를 T-004 로드맵 형식(PR #24)에 맞춰 고쳤다. 실제 열은 마이그레이션 파일이 원본이다.
     - `roadmap_items.kind` 는 T-004 값 그대로 5종 (`course`·`otherCourse`·`extracurricular`·`academic`·`external`), `track_id`·`program_id`·`md_id`·`category` 열 추가, 종류별 필수 열을 `check` 로 건다
     - `five_year_plans` 는 학생 단위가 아니라 **로드맵 단위** (`roadmap_id` 기본키, 5칸 `entries jsonb`)
     - `roadmaps.show_seasonal` 추가, 이름 40자·메모 200자·학년 1~4·주야간 `'주간'`·`'야간'` (T-004와 같게)
     - 모든 글자 열에 길이 상한 (ID 64, 과목 코드 32, 이름 100). 학교 규칙이 아니라 DB를 한 사람이 채우지 못하게 하는 입력 상한이다
   - 글자 수·값 범위는 `check` 제약으로 건다. 위 표에 없는 값 범위(학년 상한 등)는 지어내지 않고 `>= 1` 정도만 건다.

2. RLS 정책 (같은 파일)
   - `profiles`·`roadmaps`·`roadmap_items`·`five_year_plans`·`non_credit_checks`: select·insert·update·delete 모두 `owner_id = (select auth.uid())`. 역할은 `authenticated` 만.
   - `roadmap_items` insert·update 는 추가로 `roadmap_id` 가 자기 로드맵인지 확인 (`exists (select 1 from roadmaps r where r.id = roadmap_id and r.owner_id = (select auth.uid()))`).
   - `admins`: `authenticated` 가 **자기 행만 select** (`user_id = (select auth.uid())`). insert·update·delete 정책 없음.
   - `usage_anon`·`usage_flows`: RLS만 켜고 **정책은 만들지 않는다** (수집 방식은 T-033에서 정한다).
   - 남의 공개 로드맵 읽기·가져간 수 올리기·신고는 **만들지 않는다** (T-029). 관리자가 남의 데이터를 읽는 정책도 만들지 않는다 (T-034, 익명 집계만).
   - `using (true)` 같은 모두 허용 정책 금지. `anon` 역할 정책 금지.

3. `tests/db/migrations.test.ts` — SQL 파일을 문자열로 읽어 검사하는 테스트 (DB 연결 없음)
   - `supabase/migrations/*.sql` 에서 `create table` 한 모든 테이블에 `enable row level security` 가 있다
   - 마이그레이션 어디에도 `email`·`student_id`·`phone`·`real_name` 같은 열 이름이 없다 (정규식, 대소문자 무시)
   - `using (true)`, `with check (true)`, `to anon` 이 없다
   - `usage_flows` 정의 안에 `auth.users` 참조가 없다
   - 테스트용 일부러 틀린 SQL 문자열(RLS 빠짐, email 열 있음)을 넣으면 검사 함수가 실패를 낸다 (검사 함수를 `tests/db/` 안의 작은 함수로 두고 정상·실패 둘 다 확인)

4. `docs/SUPABASE.md` — 사람이 따라 하는 설정 안내 (한국어, 쉬운 말)
   - 프로젝트 만들기(무료 등급, 지역은 서울 `ap-northeast-2`), 마이그레이션 적용(SQL 편집기에 파일 내용 붙여 넣기), 구글 로그인 켜기(Google Cloud OAuth 클라이언트 만들기 → Supabase Auth Providers에 넣기, 리디렉션 주소 `https://<프로젝트>.supabase.co/auth/v1/callback`), Supabase Auth의 Site URL·Redirect URLs에 `http://localhost:3000/api/auth/callback` 과 Vercel 주소 넣기, `.env.local`·Vercel 환경변수에 값 넣기, 관리자 넣기(`insert into public.admins (user_id) values ('<uuid>');`, uuid는 Auth Users 화면에서 복사)
   - **service role 키는 이 단계에서 쓰지 않는다**고 적는다. 어디에도 붙여 넣지 않는다.
   - **용량 계산**: 1년 1,400명 기준. 테이블마다 "행 하나 크기(어림) × 1인당 행 수 × 1,400"을 표로 쓰고 **가정을 함께** 적는다 (예: 1인당 로드맵 3개, 항목 60개, 사용 기록은 동의율 30%·1인당 하루 화면 10번·한 학기 30일 사용 — 숫자는 가정이라고 표시). 무료 등급 DB 500MB 대비 몇 %인지. 사용 기록이 가장 크면 그렇다고 쓰고, 보관 기간(T-033에서 결정)에 따라 달라진다고 적는다.
   - **무료 등급 일시정지 대비**: 1주일 동안 요청이 없으면 일시정지된다. 대비책 후보(시연·테스트 전날 대시보드에서 상태 확인·재시작, 정기 요청을 보내는 예약 작업 등)를 장단점과 함께 쓰고 **결정은 사람에게 넘긴다** ("결정 필요: 임솔"). `.github/` 는 이 작업에서 고치지 않는다.
   - 위 무료 등급 한도 숫자(500MB, 1주일)는 Supabase 요금 페이지 기준이라고 적고, 확인 날짜 칸을 비워 둔다.

5. `.env.example` 에 아래 두 줄과 주석을 더한다 (값은 비움)
   ```
   # Supabase (docs/SUPABASE.md). 브라우저에 보여도 되는 값만 NEXT_PUBLIC_ 으로 둔다.
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_ANON_KEY=
   # service role 키는 지금 쓰지 않는다. 나중에 쓰더라도 NEXT_PUBLIC_ 을 붙이지 않는다.
   ```

### 건드릴 파일 (1부)
- `supabase/migrations/20261128000000_init.sql` (새로)
- `tests/db/migrations.test.ts` (새로, 검사 함수 포함 가능)
- `docs/SUPABASE.md` (새로)
- `.env.example`
- `package.json`·`package-lock.json` — **Claude가 패키지 2개만** 넣는다. Codex는 건드리지 않는다
- `docs/tasks/ROADMAP.md` T-026 상태 한 칸 (Claude)

---

## 2부: 로그인 연결 (`feat/T-026-supabase-auth`, 1부 브랜치 위)

### 해야 할 일
1. `lib/db/env.ts` — `getSupabaseEnv()`
   - `NEXT_PUBLIC_SUPABASE_URL`(URL 형식), `NEXT_PUBLIC_SUPABASE_ANON_KEY`(빈 문자열 아님)를 zod로 검사
   - 둘 다 있으면 `{ url, anonKey }`, **하나라도 없으면 `null`** (빌드·CI·로그인 없이 체험 모드에서 앱이 죽지 않게). 형식이 틀리면(값은 있는데 URL이 아님) 에러를 던진다 — 설정 실수를 숨기지 않는다
   - `SERVICE` 가 들어간 환경변수는 읽지 않는다
2. `lib/db/server.ts` — 서버용 `createSupabaseServerClient()` (`@supabase/ssr` `createServerClient` + `next/headers` `cookies()`). env가 `null` 이면 `null` 을 돌려준다
3. `lib/db/browser.ts` — 브라우저용 `createSupabaseBrowserClient()` (`createBrowserClient`). env가 `null` 이면 `null`. 파일 맨 위 `'use client'` 는 붙이지 않는다(함수 모듈)
4. `lib/db/auth.ts`
   - `getCurrentUserId(): Promise<string | null>` — `supabase.auth.getUser()` 로 확인 (`getSession()` 만 믿지 않는다)
   - `isCurrentUserAdmin(): Promise<boolean>` — `admins` 에서 자기 행이 있는지. env 없음·로그인 안 함이면 `false`
   - `safeNextPath(value: string | null): string` — 로그인 뒤 돌아갈 주소. `/` 로 시작하고 `//`·`/\` 로 시작하지 않는 것만 허용, 아니면 `'/'` (열린 리디렉션 막기)
5. `proxy.ts` (레포 루트) — 요청마다 Supabase 세션 쿠키를 갱신한다 (`@supabase/ssr` 안내대로). env가 `null` 이면 아무것도 하지 않고 통과. 정적 파일·이미지는 `matcher` 에서 뺀다. **페이지 접근을 막는 코드는 넣지 않는다** (로그인 없이 체험 모드)
6. API Route (`app/api/auth/`)
   - `login/route.ts` `GET ?next=/plan` → `signInWithOAuth({ provider: 'google', options: { redirectTo: <origin>/api/auth/callback?next=... } })` 결과 주소로 302
   - `callback/route.ts` `GET ?code=...&next=...` → `exchangeCodeForSession(code)` → `safeNextPath(next)` 로 302. 실패하면 `/?login=failed` 로 302 (에러 내용은 화면에 내보내지 않고 `console.error` 로만)
   - `logout/route.ts` `POST` → `signOut()` → 303으로 `/`
   - `me/route.ts` `GET` → `{ loggedIn: boolean, isAdmin: boolean }` 만 JSON으로. **이메일·이름·사용자 ID를 넣지 않는다.** `Cache-Control: no-store`
   - env가 `null` 이면 네 개 모두 503과 `{ error: '서버 설정이 아직 없어요' }`
7. 테스트 `tests/db/auth.test.ts`
   - `safeNextPath`: `'/plan'`→`'/plan'`, `null`·`''`→`'/'`, `'//evil.com'`·`'/\\evil.com'`·`'https://evil.com'`·`'plan'`→`'/'`
   - `getSupabaseEnv`: 둘 다 있음 → 값, 하나 없음 → `null`, URL 형식 틀림 → 에러 (환경변수는 테스트 안에서만 바꾸고 되돌린다)
   - 실제 Supabase에 연결하는 테스트는 만들지 않는다

### 건드릴 파일 (2부)
- `lib/db/env.ts`, `lib/db/server.ts`, `lib/db/browser.ts`, `lib/db/auth.ts` (새로)
- `proxy.ts` (새로, 루트)
- `app/api/auth/login/route.ts`, `callback/route.ts`, `logout/route.ts`, `me/route.ts` (새로)
- `tests/db/auth.test.ts` (새로)

---

## 건드리면 안 되는 파일 (1·2부 공통)
- `data/rules/**`
- `package.json`·`package-lock.json` (Claude가 넣은 패키지 2개 외), `next.config.*`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, `.github/**`
- `AGENTS.md`, `CLAUDE.md`
- `app/admin`·`app/me`·`app/(plan)` 등 화면 폴더, `components/`, `lib/roadmap`·`lib/analytics`·`lib/rules` (각 담당 작업에서 붙인다)

## 필요한 데이터
- 없음. 학교 규칙 데이터를 쓰지 않는다. 트랙 ID 대조는 T-028에서 한다.
- 사람이 줄 것: Supabase 프로젝트 URL·anon 키, 구글 OAuth 클라이언트 (임솔, `docs/SUPABASE.md` 순서대로). 이것이 없어도 1·2부 PR은 merge할 수 있다.

## 완료 조건
- [ ] 1부: 마이그레이션의 모든 테이블에 RLS가 켜져 있고, 남의 행을 읽는 정책이 없다 (`tests/db/migrations.test.ts` 통과)
- [ ] 1부: 이메일·학번·이름·전화 열이 없고, `usage_flows` 는 계정과 이어지지 않는다
- [ ] 1부: `docs/SUPABASE.md` 에 설정 순서, 가정을 밝힌 용량 표, 일시정지 대비 후보와 "결정 필요" 표시가 있다
- [ ] 2부: Supabase 환경변수 없이 `npm run build` 가 통과하고, `/api/auth/me` 가 503을 준다
- [ ] 2부: `/api/auth/me` 응답에 이메일·ID가 없다
- [ ] 2부: `safeNextPath`·`getSupabaseEnv` 정상·경계 테스트 통과
- [ ] 2부(사람 확인, merge 뒤 가능): 설정을 넣고 `/api/auth/login` → 구글 → `/api/auth/me` 가 `loggedIn: true`. admins에 넣은 계정은 `isAdmin: true`
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (특히 4-3: 이메일 복사 금지, RLS, service role 키 금지)

## 하지 말 것
- service role 키를 쓰는 코드 (이 작업에는 필요 없다)
- 로그인 버튼·화면 만들기 (S01은 T-028·T-022)
- 공개 로드맵 읽기, 사용 기록 수집 정책, 관리자 집계 (T-029·T-033·T-034)
- 보관 기간·동의 문구 정하기 (T-033, 사람 결정)
- 테스트를 통과시키려고 검사를 약하게 하기, `any`·`@ts-ignore`, 에러를 삼키는 `try/catch`
- 패키지 추가, 설정 파일 변경

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (명령어 출력 요약)
- 읽은 Next.js 문서와, 안내와 다르게 한 곳이 있으면 이유
- 막힌 점·사람이 결정해야 할 점
