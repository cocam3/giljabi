# 작업지시서 T-028: 로그인과 서버 저장 + 내 로드맵 목록 (S20·S01)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-02 작성 (임솔 시험 기간, ROADMAP 순서대로 미리 진행). 크기가 L이라 **세 PR**로 나눈다.
> 실제 Supabase 프로젝트가 아직 없다. 1·2부는 가짜 DB·개발용 메모리 저장소(T-036)로 테스트하고, 실제 DB 확인은 임솔이 프로젝트를 만든 뒤 한다 (`docs/PENDING.md`).

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo (리뷰 순환 임솔 → 2junewoo, `components/roadmap`·`app/(plan)` 담당이기도 함)
- 브랜치
  - 1부 `feat/T-028-supabase-repo`: Supabase 저장소 (서버)
  - 2부 `feat/T-028-roadmap-api`: 저장소 API + 브라우저용 저장소
  - 3부 `feat/T-028-plan-account`: 화면 (S20 복사·공개, S01 로그인·올리기·계정 데이터 지우기, 저장소 바꾸기)
- 선행: T-004(merge), T-026(merge), T-036 1·2부(#38·#39), 3부는 T-006 1부(#31)·T-022(#33)

## 목표 (한두 문장)
로그인한 학생의 기본 정보·로드맵·5년 계획·비학점 체크가 계정(Supabase)에 저장되고, 다른 기기에서 로그인해도 같은 로드맵이 보인다.
로그인하지 않은 학생은 지금처럼 이 기기에 저장한다. 화면 코드는 어느 저장소인지 몰라도 된다 (같은 `RoadmapRepository` 인터페이스).

## 배경
- `docs/SCREENS.md` S01·S20, 7장(저장하는 것), 1-3(로그인 없이도 끝까지).
- AGENTS.md 4-3: 로그인한 학생은 7장 표 항목만 저장. **이메일·학번·이름·공고 원문은 어디에도 저장하지 않는다.** 서비스 키는 쓰지 않는다 (anon 키 + 학생 세션 + RLS).
- DB: `supabase/migrations/20261128000000_init.sql` (T-026). **이 작업에서 `supabase/` 는 고치지 않는다.** 바꿔야 하면 멈추고 알린다 (Code Owner 경로).

---

## 1부 — Supabase 저장소 (`feat/T-028-supabase-repo`, #39 위)

### 1. 변환 함수 (순수) — `lib/db/rowMapping.ts`
T-004 형식 ↔ DB 행. 양방향 변환과 테스트.

| T-004 | DB |
|---|---|
| `Profile.admissionYear / dayNight / currentYear / currentSemester` | `profiles.entry_year / division / grade / semester` |
| `Roadmap.id, name, track1Id, track2Id, career, showSeasonal, isPublic` | `roadmaps.id, name, track1_id, track2_id, career, show_seasonal, is_public` |
| 대표 로드맵(`primaryRoadmapId`) | `roadmaps.is_main` (사용자당 하나, 부분 유니크 인덱스) |
| `Roadmap.createdAt / updatedAt` | `roadmaps.created_at / updated_at` (**DB가 정함**, 아래 주의 1) |
| `items[i]` (배열 순서) | `roadmap_items` 행, `position = i` |
| item `completed`, `memo`(없으면 `""`) | `done`, `memo` |
| course: `courseCode, courseName, credits, trackId` | `course_code, name, credits, track_id` |
| otherCourse: `name, credits` / extracurricular: `name, programId` / academic: `name, mdId` / external: `category, name` | `name, credits` / `name, program_id` / `name, md_id` / `category, name` |
| `fiveYearPlan` | `five_year_plans.entries` (jsonb, 로드맵마다 한 행) |
| `NonCreditChecks` (`ruleId → boolean`) | `non_credit_checks (requirement_id, done)` |

- DB → T-004 변환 결과는 반드시 T-004 zod 스키마(`roadmapSchema` 등)로 검증한다. 검증에 실패한 로드맵은 버리지 말고 `RoadmapStorageError("invalid")` 로 알린다 (서버 데이터가 깨졌다는 뜻이라 숨기지 않음).
- 메모: DB는 `memo not null default ''`. T-004는 `memo` 선택. `""` ↔ 없음으로 맞춘다.

**주의**
1. `roadmaps` 는 학생에게 `created_at`·`updated_at`·`is_hidden`·`import_count`·`owner_id` 쓰기 권한이 없다 (열 단위 grant). 넣을 수 있는 열만 보낸다. 시각은 DB 기본값·트리거가 정한다. 그래서 저장 후 다시 읽은 `updatedAt` 은 보낸 값과 다를 수 있다 (정상).
2. `roadmaps.id` 는 `update` 권한이 없다. **`upsert` 를 쓰지 않는다.** 있으면 `update`(허용 열만), 없으면 `insert`.
3. `roadmaps.id`·`roadmap_items.id` 는 uuid다. uuid가 아닌 ID(예: 이 기기에서 만든 옛 데이터)는 저장 전에 `invalid` 로 막는다. 올리기(3부)에서 새 uuid로 바꾼다.
4. `credits` 는 `numeric(3,1)` 이다 (0~99.9, 소수 한 자리). 범위를 넘으면 `invalid`.

### 2. 저장소 — `lib/db/supabaseRepository.ts`
`createSupabaseRepository(client: SupabaseClient, userId: string): RoadmapRepository`
- 동작은 T-004 인터페이스 주석·로컬 저장소와 같게 한다 (처음 저장한 로드맵이 대표, 대표를 지우면 `updatedAt` 최신이 대표, 목록 `updatedAt` 내림차순, 없는 로드맵 대표 지정은 `not_found`).
- `saveRoadmap`: 로드맵 행 insert/update → 항목은 **id 기준으로 insert/update 한 뒤 목록에 없는 항목을 지운다** (중간에 실패해도 항목이 통째로 사라지지 않게. 먼저 다 지우고 다시 넣지 않는다) → 5년 계획 행 insert/update. 대표가 없으면 이 로드맵을 대표로.
- `setPrimaryRoadmap`: 기존 대표 `is_main=false` → 새 대표 `true` 순서 (부분 유니크 인덱스 충돌 방지).
- `clearAll`: 이 학생의 앱 테이블 행을 모두 지운다 (`roadmaps` 지우면 항목·5년 계획은 cascade). 로그인 계정(auth.users)은 지우지 않는다.
- 모든 쿼리는 `owner_id = userId` 조건을 함께 건다 (RLS가 막더라도 코드에서도 범위를 좁힘).
- Supabase 오류는 `RoadmapStorageError("unavailable")` 로 바꾸고, 서버 로그에는 오류 코드만 남긴다 (행 내용·이메일 금지).

### 3. 저장소 고르기 연결 — `lib/db/repository.ts`
- `supabase` 모드 분기를 `createSupabaseRepository(await createSupabaseServerClient(), userId)` 로 바꾼다. 함수가 async가 되면 이름·주석을 맞추고 테스트를 고친다.

### 4. 테스트
- `tests/db/rowMapping.test.ts`: 5종 항목 각각 왕복(T-004 → DB → T-004), memo `""`, credits 경계(0, 99.9, 100 → invalid, 3.25 → invalid), uuid 아닌 ID → invalid, 5년 계획 왕복, 깨진 DB 행 → invalid
- `tests/db/supabaseRepository.test.ts`: 가짜 Supabase 클라이언트(테이블별 메모리 배열을 흉내 내는 작은 가짜, 테스트 파일 안에)로
  - T-036의 공통 시나리오(`tests/db/memoryRepository.test.ts` 의 `describe.each`)에 Supabase 저장소도 넣어 같은 동작인지 확인 (시각 비교는 DB가 정한 값 기준으로 조정)
  - `roadmaps` 에 허용되지 않은 열(`is_hidden`, `import_count`, `owner_id`, `created_at`, `updated_at`)을 보내지 않는다
  - `upsert` 를 부르지 않는다
  - 항목 저장 중 실패하면 기존 항목이 남아 있다
- 가짜 클라이언트로는 RLS를 확인할 수 없다. **실제 DB 확인 항목**을 PR 설명에 체크리스트로 적는다 (임솔이 프로젝트를 만든 뒤 확인).

### 1부 건드릴 파일
- `lib/db/rowMapping.ts`(새), `lib/db/supabaseRepository.ts`(새), `lib/db/repository.ts`
- `tests/db/rowMapping.test.ts`(새), `tests/db/supabaseRepository.test.ts`(새), `tests/db/memoryRepository.test.ts`·`tests/db/repository.test.ts`(공통 시나리오에 추가·모드 테스트 수정만)

---

## 2부 — 저장소 API + 브라우저용 저장소 (`feat/T-028-roadmap-api`, 1부 위)

### 5. API Route — `app/api/me/...`
로그인한 학생만. 로그인 안 했으면 401, 모드 `none` 이면 503. 모든 응답 `Cache-Control: no-store`. 요청 본문은 T-004 zod 스키마로 검증(400).

| 경로 | 메서드 | 저장소 메서드 |
|---|---|---|
| `/api/me/profile` | GET, PUT | `getProfile`, `saveProfile` |
| `/api/me/roadmaps` | GET | `listRoadmaps` + `getPrimaryRoadmapId` (한 번에) |
| `/api/me/roadmaps/[id]` | GET, PUT, DELETE | `getRoadmap`, `saveRoadmap`(본문 id = 경로 id), `deleteRoadmap` |
| `/api/me/roadmaps/[id]/primary` | POST | `setPrimaryRoadmap` |
| `/api/me/non-credit-checks` | GET, PUT | `getNonCreditChecks`, `setNonCreditCheck` |
| `/api/me/data` | DELETE | `clearAll` |

- 저장소는 `getServerRoadmapRepository(userId)` 로만 얻는다. 개발 서버(키 없음)에서는 T-036 메모리 저장소가 된다.
- `RoadmapStorageError` 코드 → `invalid` 400, `not_found` 404, `quota` 413, `unavailable` 503. 응답 본문은 `{ error: message, code }`.
- 본문 크기 상한 200KB (로드맵 하나 기준 넉넉히). 넘으면 413.
- 쓰기 요청(PUT·POST·DELETE)은 같은 출처만 받는다 (`Origin` 이 요청 URL과 다르면 403). 쿠키 로그인이라 다른 사이트에서 보내는 요청을 막기 위함.

### 6. 브라우저용 저장소 — `lib/db/apiRepository.ts`
`createApiRepository(fetchFn = fetch): RoadmapRepository` — 5번 API를 부르는 구현. 오류 응답은 같은 `RoadmapStorageError` 코드로 되돌린다. 네트워크 오류는 `unavailable`.

### 7. 테스트
- `tests/db/roadmapApi.test.ts`: 개발 모드(메모리 저장소)에서 route 함수를 직접 불러 로그인 안 함 401 / 학생 로그인 후 저장·목록·대표·삭제·비학점·전체 지우기 / 다른 사용자(관리자 쿠키) 데이터와 섞이지 않음 / 잘못된 본문 400 / 경로 id와 본문 id 다르면 400 / 다른 Origin 403 / 200KB 초과 413 / `none` 모드 503
- `tests/db/apiRepository.test.ts`: 가짜 fetch로 각 메서드의 요청 모양과 오류 코드 변환
- 가능하면 `createApiRepository` + route 함수를 이은 테스트에 T-036 공통 시나리오를 한 번 더 돌린다.

### 2부 건드릴 파일
- `app/api/me/**`(새), `lib/db/apiRepository.ts`(새), `tests/db/roadmapApi.test.ts`·`apiRepository.test.ts`(새)

---

## 3부 — 화면 (`feat/T-028-plan-account`, 2부 #48 위 + main)
> 2026-12-03 구체화: T-006 1부(#31)·T-022(#33)가 main에 들어와 화면 코드를 보고 정했다. 2junewoo의 열린 PR(#35·#36·#49)과 덜 부딪히게 **훅의 반환 모양을 바꾸지 않는** 방식으로 한다.

### 8. 저장소 고르기 — `components/roadmap/useRoadmapRepository.ts` (2junewoo 파일, 이유: T-028 교체 지점으로 T-006에서 정한 곳)
- 반환 타입은 지금 그대로(`LocalRoadmapRepository \| null`). 기존 호출부(`RoadmapList`·`NewRoadmapForm`·`ProfileClient`·#35의 `RoadmapEditor`)를 고치지 않아도 되게 한다.
- 처음에 `GET /api/auth/me` 를 한 번 부른다. **답이 오기 전에는 `null`** (어느 저장소인지 모르는 채로 쓰지 않게).
  - `loggedIn: true` → `createApiRepository()` 에 `getLoadReport: () => ({ recovered: false, droppedRoadmaps: 0 })` 를 붙여 돌려준다.
  - `loggedIn: false`, 503(설정 없음), 네트워크 오류 → 지금처럼 로컬 저장소.
- 새 훅 `useLocalRoadmapRepository()` (같은 파일): 로그인 여부와 상관없이 **항상 이 기기 저장소**. "이 기기" 동작(지우기·올리기)에만 쓴다.
- 새 훅 `useAccountStatus()` (`components/account/useAccountStatus.ts`): `{ status: "loading" \| "loggedOut" \| "loggedIn" \| "unavailable", isAdmin, devMode }`. 위 훅과 같은 요청 결과를 나눠 쓴다(모듈 안 한 번만 요청, 로그인·로그아웃 뒤엔 새로 고침).

### 9. S01 계정 — `app/me/AccountSection.tsx`(새), `app/me/ProfileClient.tsx`, `app/me/ClearDataSection.tsx`
- `ClearDataSection` 은 **`useLocalRoadmapRepository()` 의 저장소만** 받게 바꾼다. 로그인 중에 "이 기기에 저장된 내 정보 모두 지우기"를 눌러 계정 데이터가 지워지는 일을 막는다 (2junewoo 파일, 이 이유를 PR에 적음).
- `AccountSection` (S01 맨 위)
  - 로그인 안 함: [구글로 로그인] → `/api/auth/login?next=/me`. 개발 서버(`devMode`)면 버튼 옆에 "개발용 가짜 로그인" 표시.
  - 로그인 중: "로그인되어 있어요" + [로그아웃](`POST /api/auth/logout`, 폼). 이메일·이름은 보여 주지 않는다 (받지도 않음).
  - **올리기**: 로그인 중이고 이 기기에 로드맵이 있으면 "이 기기의 로드맵 N개를 계정에 올릴까요?" [올리기] [나중에].
    - [올리기]: `planUpload(local, account)` (아래 10번) 결과대로 계정 저장소에 저장. 기본 정보는 계정에 없을 때만 올린다. 비학점 체크는 계정에 없는 키만.
    - 올린 뒤 "N개를 올렸어요. 이 기기의 로드맵은 그대로 있어요." 이 기기 데이터는 지우지 않는다.
    - 이미 계정에 같은 id가 있는 로드맵은 건너뛰고 개수를 알려 준다 (덮어쓰지 않음).
  - **[내 계정 데이터 모두 지우기]** (로그인 중만): 확인 문구 "계정에 저장된 기본 정보·로드맵 N개·5년 계획·비학점 체크가 지워져요. 로그인 계정은 남아요." → `DELETE /api/me/data`.

### 10. S20 카드 — `components/roadmap/RoadmapList.tsx` (2junewoo 파일)
- [복사하기]: `copyRoadmap(roadmap, makeId, now)` → 새 uuid(항목 id도 새로), 이름 뒤 " 복사본"(40자 맞춤, 글자 단위), 대표 아님, 비공개, 5년 계획 그대로. 저장 후 목록 새로 고침.
- [공개하기 / 공개 취소]: **로그인 중에만** 보인다 (로그인 안 했으면 "공개하려면 로그인하세요" 안내 링크 → `/me`). 누르면 카드 안에 "공개되는 것: 트랙·희망 진로·학기별 항목 종류와 이름 / 공개되지 않는 것: 완료 여부·메모·학점 메모·졸업 후 5년 계획·내 기본 정보" + [공개하기][취소]. 확인하면 `isPublic: true` 로 저장. 공개 로드맵 보기는 T-029.
- 카드에 "공개 중" 표시.

### 11. 순수 함수 — `lib/db/accountView.ts`(새) + `tests/db/accountView.test.ts`
- `copyRoadmap(roadmap, makeId, now)`: 위 규칙. 이름 경계(37·38·40자, 이모지).
- `planUpload(localRoadmaps, accountRoadmaps)`: `{ toUpload, skipped }`. uuid가 아닌 id는 새 uuid로(항목 id 포함), `isPublic: false` 로.
- `meResponseToStatus(response)`: `/api/auth/me` 응답 → 8번 `status`.

### 3부 건드릴 파일
- `components/roadmap/useRoadmapRepository.ts`, `components/roadmap/RoadmapList.tsx` (2junewoo 담당 — PR에 이유)
- `components/account/useAccountStatus.ts`(새)
- `app/me/AccountSection.tsx`(새), `app/me/ProfileClient.tsx`, `app/me/ClearDataSection.tsx` (2junewoo 담당 — PR에 이유)
- `lib/db/accountView.ts`(새), `tests/db/accountView.test.ts`(새)

### 3부 완료 조건
- [ ] 키 없는 개발 서버: 로그인 안 한 상태로 로드맵 2개 → `/me` 에서 가짜 로그인 → "로드맵 2개를 올릴까요?" → [올리기] → `/plan` 에 2개(계정, 메모리 저장소) → 로그아웃하면 이 기기 2개가 그대로
- [ ] 로그인 중 "이 기기 정보 지우기"가 계정 데이터를 지우지 않는다 (훅 분리, 수동 확인)
- [ ] 복사하기·공개하기·공개 취소가 되고 새로 고침 뒤에도 남는다 (로그인 중)
- [ ] 로그인 안 한 상태에서는 공개 버튼 대신 안내
- [ ] 11번 테스트 전부, `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] 375px 폭에서 S01·S20 가로 스크롤 없음

---

## 건드리면 안 되는 파일 (공통)
- `supabase/**`, `data/rules/**`
- `lib/roadmap/**`, `tests/roadmap/**` (import만), `lib/data/**`, `lib/rules/**`
- `proxy.ts`, `lib/db/env.ts`·`server.ts`·`browser.ts`·`mode.ts`·`devAuth.ts`·`memoryRepository.ts` (import만)
- `package.json`, `package-lock.json`, 설정 파일, `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`

## 필요한 데이터
없음 (학교 규칙 데이터를 쓰지 않음). 실제 DB 확인은 Supabase 프로젝트 필요 (임솔).

## 완료 조건
- [ ] (1부) 4번 테스트 전부. 공통 시나리오가 로컬·메모리·Supabase(가짜 DB) 세 저장소에서 같다
- [ ] (2부) 7번 테스트 전부. 개발 서버에서 `/api/auth/login` 후 `curl` 로 로드맵 저장 → 목록에 보임
- [ ] 각 부 `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] 이메일·서비스 키가 코드에 없다 (검색), 서버 로그에 행 내용이 없다
- [ ] AGENTS.md 4장 위반 없음

## 하지 말 것
- `supabase/` 고치기, 서비스 키 쓰기, `upsert` 로 `roadmaps` 쓰기
- 이메일·이름을 앱 테이블이나 응답에 넣기
- 공개 로드맵 보기·가져오기(T-029), 사용 기록(T-033)
- 패키지 추가, 범위 밖 리팩터링

## 사람이 확인할 점
1. (임솔, Supabase 만든 뒤) 실제 DB에서: 학생 A가 학생 B의 로드맵을 읽기·쓰기 못함, `is_hidden`·`import_count` 를 못 바꿈, 대표가 둘이 되지 않음, 계정 지우면 행이 같이 지워짐 → `docs/PENDING.md` 에 체크리스트로 남긴다.
2. (팀) `useRoadmapRepository` 를 3부에서 임솔(Claude) 쪽이 고치는 것 — 2junewoo 리뷰.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (테스트 개수, 네 명령의 마지막 출력 줄)
- 막힌 점·사람이 결정해야 할 점
