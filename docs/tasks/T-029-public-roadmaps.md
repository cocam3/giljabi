# 작업지시서 T-029: 다른 학생 로드맵 둘러보기·가져오기

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-19 작성. 원본: `docs/SCREENS.md` S13·S14, 확정 18·19·21·23·24, 7장 / `AGENTS.md` 4-3.

## 담당
- 지시서 작성: Claude / 구현: Codex (임솔 담당 작업)
- PR 3개, 순서대로

| 부 | 브랜치 | 내용 | 확인 | 선행 |
|---|---|---|---|---|
| 1부 | `feat/T-029-public-sql` | 마이그레이션 (공개용 함수·신고 테이블) | 2junewoo 리뷰 + **kyu0lee Code Owner 승인** (`supabase/`) | 없음 |
| 2부 | `feat/T-029-public-api` | 서버 저장소 + API + 개발 서버 예시 목록 | 2junewoo | #85 (T-037 1부) merge, 1부의 함수 이름·모양 |
| 3부 | `feat/T-029-public-screens` | S13·S14 화면, 가져오기, 신고 | 2junewoo | 2부 |

1부가 승인을 기다리는 동안 2·3부는 개발 서버(메모리 저장소)로 진행할 수 있다.

## 목표 (한두 문장)
학생이 로그인 없이 다른 학생이 공개한 로드맵과 추천 조합 예시를 표로 찾아보고, 마음에 드는 것을 내 로드맵으로 가져와 바로 고칠 수 있다.

## 배경
찾다 단계, OT 1순위 (2) 공유. 공개하기 버튼은 T-028(S20)에서 이미 만들었지만, 공개한 로드맵을 남이 읽는 길은 아직 없다.

## 정한 것

### 공개 범위 (가장 중요)
| 서버가 남에게 주는 것 | 주지 않는 것 |
|---|---|
| 로드맵 id, 유형(학생 공개 / 예시), 1·2트랙 id, 희망 진로, 학기 수, 가져간 수 | **로드맵 이름**, `owner_id`, 대표 여부, 만든·고친 시각, 숨김 여부 |
| 항목의 학기·종류·이름, 그 이름을 학교 데이터에서 찾는 번호(`course_code`·`track_id`·`program_id`·`md_id`), 교외활동 구분(`category`), 순서 | **완료 여부, 메모, 항목 id, 기타 과목의 학점** |
| | 졸업 후 5년 계획, 학기 목표, 기본 정보, 비학점 체크 |

- 기존 테이블의 RLS 정책은 **바꾸지 않는다**. RLS는 행 단위라 공개 행을 남에게 열면 이름·메모·완료 여부까지 읽힌다. 남에게 줄 열만 고르는 함수로만 연다.
- 교과 학점은 서버가 주지 않고, 가져올 때 `data/rules/courses.csv` 에서 다시 찾는다.

### 목록
- 나오는 조건: `is_public = true`, `is_hidden = false`, 항목이 1개 이상.
- 트랙 필터는 두 칸이고 **순서를 따지지 않는다**. 하나만 고르면 1·2트랙 어느 쪽이든 그 트랙이 있는 로드맵, 둘 다 고르면 두 트랙이 다 있는 로드맵 (표에는 1·2트랙을 그대로 보여 줌).
- 정렬: 가져간 수 많은 순 → 최근에 고친 순 → id. 20개씩 [더 보기].

### 가져오기
- 로그인 안 했으면 이 기기, 로그인했으면 계정에 저장한다 (`useRoadmapRepository`).
- 저장이 **성공한 뒤에만** 가져간 수를 올린다. 수를 못 올려도 가져오기는 성공이다.
- 내 로드맵을 내가 가져오면 세지 않는다. 같은 브라우저에서 같은 로드맵은 한 번만 센다 (이 기기에 가져온 id만 기억). 누가 무엇을 가져갔는지는 **서버에 남기지 않는다**.

### 신고
- 이유는 정해진 4개 중 하나: `privacy` 개인정보가 보여요 / `abuse` 욕설·불쾌한 내용이에요 / `spam` 광고·장난이에요 / `other` 기타.
- 글 입력칸은 없다. 신고한 사람 정보도 저장하지 않는다. 이유별 횟수만 센다.
- 신고했다고 자동으로 숨기지 않는다. 숨기기는 관리자 화면(T-034, kyu0lee)에서 한다.

---

## 1부 — 마이그레이션

### 해야 할 일
새 파일 `supabase/migrations/20261219000000_public_roadmaps.sql` 하나. 이미 있는 마이그레이션 파일은 고치지 않는다. `begin; … commit;` 으로 감싼다.

1. **예시 표시 열**: `roadmaps.is_example bool not null default false`. 학생(`anon`·`authenticated`)에게 쓰기 권한을 주지 않는다 (지금 열 단위 grant에 더하지 않으면 된다). T-037 2부에서 쓴다.
2. **수정 시각 트리거**: 지금 `roadmaps_updated_at` 은 어떤 열이 바뀌어도 `updated_at` 을 바꾼다. 이대로면 남이 가져갈 때마다 주인의 목록 순서가 바뀐다. 트리거를 다시 만들어 학생이 고치는 열(`name, track1_id, track2_id, career, show_seasonal, is_main, is_public`)을 바꿀 때만 동작하게 한다 (`before update of …`). 학생이 저장할 때의 동작은 지금과 같아야 한다.
3. **신고 테이블** `roadmap_reports`: `roadmap_id uuid`(→ `roadmaps` , on delete cascade), `reason text`(4개 값, 길이 check 포함), `report_count int`(1 이상), `created_at`, `updated_at`. 기본키 `(roadmap_id, reason)`. RLS를 켜고 **정책은 만들지 않는다**. `anon`·`authenticated` 의 테이블 권한을 모두 회수한다. `set_updated_at` 트리거를 붙인다.
4. **함수 4개** (아래 표). 모두 `security definer`, `set search_path = ''`, 테이블·함수 이름은 스키마까지 쓴다. 동적 SQL(`execute`)은 쓰지 않는다. 실행 권한은 `public`·`anon`·`authenticated` 에서 먼저 회수한 뒤 `anon`·`authenticated` 에게만 다시 준다.

| 함수 | 돌려주는 것 | 규칙 |
|---|---|---|
| `list_public_roadmaps(p_track_a text, p_track_b text, p_career text, p_example bool, p_limit int, p_offset int)` | 표: `id, is_example, track1_id, track2_id, career, term_count, import_count, total_count` | 빈 조건은 `null`. 진로는 대소문자 구분 없이 포함 검색하되 `%`·`_` 가 특수 문자로 쓰이지 않게 `strpos(lower(...), lower(...)) > 0` 으로. `p_limit` 은 1~50, `p_offset` 은 0~10000으로 함수 안에서 맞춘다. `total_count` 는 조건에 맞는 전체 수. `stable` |
| `get_public_roadmap(p_id uuid)` | `jsonb` 하나: 위 열(`total_count` 제외) + `show_seasonal` + `items` 배열(`term, kind, name, course_code, track_id, program_id, md_id, category`, `position, id` 순) | 공개가 아니거나 숨긴 것, 항목이 없는 것, 없는 id는 모두 똑같이 `null`. `stable` |
| `record_roadmap_import(p_id uuid)` | 없음 | 공개·숨김 아님·`owner_id is distinct from auth.uid()` 일 때만 `import_count + 1` 을 한 문장으로. 아니면 조용히 아무 일도 하지 않음 |
| `report_public_roadmap(p_id uuid, p_reason text)` | 없음 | 공개·숨김 아닐 때만. `insert … on conflict do update set report_count = report_count + 1` |

5. 파일 맨 위 주석에 "왜 RLS 정책이 아니라 함수인가"를 두 줄로 적는다.

### 건드릴 파일
- `supabase/migrations/20261219000000_public_roadmaps.sql` (새)
- `tests/db/migrations.test.ts` — 아래 검사 추가. 기존 검사를 지우거나 약하게 하지 않는다

### 완료 조건
- [ ] 기존 마이그레이션 테스트가 새 파일까지 포함해 통과 (RLS·글자 수 상한·모두 허용 정책 금지)
- [ ] 새 테스트: `security definer` 함수마다 `set search_path = ''` 와 실행 권한 회수가 있다 / 두 조회 함수 본문에 `owner_id`(조인·비교 제외한 반환), `memo`, `done`, `credits`, `five_year_plans`, 로드맵 `name` 반환이 없다 / `roadmap_reports` 에 정책이 없다 / `is_example`·`import_count`·`is_hidden` 이 학생 grant 목록에 없다
- [ ] 새 테스트마다 **일부러 어긴 SQL을 잡는 사례**가 하나 이상 있다
- [ ] lint·typecheck·test·build 통과
- [ ] (사람, Supabase를 만든 뒤) 실제 DB 확인 목록을 PR 설명에 적는다: 로그인 안 한 사람이 테이블을 직접 읽으면 0행 / 비공개·숨김 로드맵은 함수로도 안 보임 / 가져온 뒤 주인의 `updated_at` 이 그대로 / 학생이 `is_example` 을 못 바꿈

---

## 2부 — 서버 저장소와 API

### 해야 할 일
1. `lib/db/publicRoadmaps.ts` (새): 형식과 인터페이스.
   - zod 스키마 `publicRoadmapSummarySchema`, `publicRoadmapSchema`, `publicRoadmapListSchema`(`{ roadmaps, total }`), `reportReasonSchema`, 목록 조건 스키마. 화면과 API가 같이 쓴다.
   - 항목은 종류별 구분 유니온(`course` 는 `courseCode`·`trackId`·`name`, `external` 은 `category` …). `strictObject` 를 써서 모르는 필드가 섞이면 실패하게 한다.
   - `PublicRoadmapRepository`: `list(filter)`, `get(id)`, `recordImport(id)`, `report(id, reason)`.
   - 브라우저에서도 import하므로 서버 전용 모듈을 끌어오지 않는다.
2. `lib/db/publicSupabase.ts` (새): 1부 함수 4개를 `rpc` 로 부르고 결과를 위 스키마로 검증한다. uuid가 아닌 id는 DB에 묻지 않고 `null`. DB 오류 원문은 밖으로 내보내지 않는다.
3. `lib/db/publicMemory.ts` (새, 개발 서버 전용): 메모리 저장소의 공개 로드맵(유형 학생 공개) + T-037 생성 함수의 공개 로드맵 묶음(유형 예시, 가져간 수 포함). 1부 함수와 **같은 조건·정렬·공개 범위**를 지킨다. 같은 시드·시각을 쓰고 서버가 켜져 있는 동안 한 번만 만든다.
   - 예시 모듈은 `if (process.env.NODE_ENV === "development")` 안에서 동적 import만 한다 (#85와 같은 방법).
4. `lib/db/publicRepository.ts` (새): `getBackendMode()` 에 따라 고른다. `none` 이면 `RoadmapStorageError("unavailable")`.
5. API (로그인 없이 됨, 응답은 모두 `Cache-Control: no-store`)
   - `GET /api/roadmaps?trackA=&trackB=&career=&type=student|example&offset=` → `{ roadmaps, total }`. 한 번에 20개
   - `GET /api/roadmaps/[id]` → 공개 로드맵 하나, 없으면 404
   - `POST /api/roadmaps/[id]/import` → 204
   - `POST /api/roadmaps/[id]/report` `{ reason }` → 204
   - POST는 `app/api/me/_shared.ts` 와 같은 출처 검사와 본문 크기 제한을 쓴다. 그 파일의 도우미를 `export` 해서 다시 쓰고 복사하지 않는다. `/api/me` 의 동작은 바꾸지 않는다.
   - 잘못된 조건·이유는 400. 글자 수 상한은 트랙 id 64, 진로 100.
   - 없는 id에 import·report를 보내도 204로 답한다 (비공개 로드맵이 있는지 알려 주지 않으려고).

### 건드릴 파일
- 위 새 파일, `app/api/roadmaps/**` (새)
- `app/api/me/_shared.ts` — 도우미 `export`
- `lib/db/memoryRepository.ts` — 기본 저장소를 읽는 함수 `export` 정도만
- `tests/db/publicRoadmaps.test.ts`, `tests/db/publicRoadmapsApi.test.ts` (새)

### 완료 조건
- [ ] 테스트: 비공개 로드맵이 목록·보기에 안 나옴 / 응답 JSON 전체에 로드맵 이름·메모·완료 여부·5년 계획·계정 id·기타 과목 학점이 없음 (찾기 쉬운 글자를 넣어 두고 문자열로 검사) / 트랙 필터 순서 무관 / `%`·`_` 가 글자 그대로 검색됨 / 정렬과 20·21개 경계 / 내 것 가져오기는 안 셈 / `none` 이면 503 / 다른 출처 POST는 403
- [ ] 메모리와 Supabase(가짜 클라이언트) 저장소가 같은 형식을 돌려준다
- [ ] lint·typecheck·test·build 통과
- [ ] 배포 묶음 확인: `npm run build` 뒤 `.next/server/app/api/roadmaps/**/route.js.nft.json` 에 `tests/`·`docs/` 파일이 0개

---

## 3부 — 화면

### 해야 할 일
1. `lib/db/publicRoadmapView.ts` (새, 순수 함수)
   - `importPublicRoadmap(source, courses, makeId, now): Roadmap`
     - 이름은 "가져온 로드맵", 희망 진로가 있으면 "가져온 로드맵 · (진로)". 40자에 맞춰 글자 단위로 자른다 (`copyRoadmap` 처럼 이모지를 반으로 자르지 않음).
     - 새 id, 비공개, 완료 모두 `false`, 메모 없음, 5년 계획 빈 값. 계절학기 항목이 있으면 계절학기 보이기를 켠다.
     - 교과: `courses` 에서 (같은 트랙 + 과목 코드)로 먼저, 없으면 로드맵의 다른 트랙에서 찾아 이름·학점을 그 값으로 쓴다. **못 찾으면 지우지 않고** 원래 이름과 학점 0으로 넣는다. S21이 이미 "확인 필요"를 붙인다.
     - 기타 과목: 학점 0, 메모 "학점을 확인해 주세요. 가져온 로드맵에는 학점이 없어요."
   - `coursesToCheck(source, courses)`: 학교 데이터에서 못 찾은 교과 목록.
2. **S13 `/roadmaps`** — `app/roadmaps/page.tsx`, `components/roadmaps/PublicRoadmapList.tsx`
   - 유형 탭 [전체] [학생 공개] [추천 조합 예시], 트랙 두 칸(운영 중인 트랙), 희망 진로 검색, [찾기], 전체 개수, [더 보기].
   - 표 열: 유형 · 희망 진로 · 1트랙 · 2트랙 · 학기 수 · 가져간 수. 작성자는 "익명" 한 줄 안내. 휴대폰 폭에서는 줄마다 카드로 접는다.
   - 예시는 줄마다 **"예시 데이터"** 딱지.
   - 조건은 주소에 둔다 (`/roadmaps?trackA=…&trackB=…`). T-032가 이 주소로 링크한다.
   - 비었을 때: "조건에 맞는 로드맵이 아직 없어요" + [조건 지우기]. 503이면 "지금은 다른 학생 로드맵을 볼 수 없어요. 내 로드맵은 그대로 쓸 수 있어요." 실패하면 [다시 시도].
3. **S14 `/roadmaps/[id]`** — `app/roadmaps/[id]/page.tsx`, `components/roadmaps/PublicRoadmapView.tsx`
   - S21과 같은 학기 칸 배치를 읽기 전용으로. `TermGrid` 는 편집·드래그용이라 쓰지 않고 작은 읽기 전용 칸을 새로 만든다. 항목은 이름·종류만. 빈 정규 학기도 칸을 보여 준다.
   - 예시면 맨 위에 "예시 데이터" 안내. 학교 데이터에 없는 교과에는 "확인 필요"와 위에 개수.
   - **[내 로드맵으로 가져오기]** → 저장 → 가져간 수 올리기(`keepalive: true`, 실패 무시) → `/plan/{새 id}`. 두 번 눌러도 하나만 만든다. 저장 실패는 화면에 알린다.
   - 학교 데이터를 못 읽으면 가져오기를 막고 "학교 데이터가 없어 지금은 가져올 수 없어요"를 보여 준다 (학점이 모두 0이 되므로).
   - [신고] → 이유 4개 중 하나 고르기 → 보내기 → "알려 주셔서 고마워요. 관리자가 확인할게요."
   - 없는 id·공개 취소된 로드맵: "공개가 끝났거나 없는 로드맵이에요" + 목록 링크.
4. 들어가는 길: `/find` 와 `/plan` 에 [다른 학생 로드맵 둘러보기] 링크 한 줄씩. 홈 카드는 2junewoo의 T-021에서 넣는다.

학교 데이터는 `loadPlanRules()` 로 읽는다. 개발 서버에서만, 학교 데이터가 없으면 #85의 `loadDemoRules()` 로 대신 읽는다 (`app/roadmaps/loadRoadmapRules.ts` 새 파일, `NODE_ENV` 조건 안 동적 import, T-011과 같은 방식). 예시 로드맵이 그 데이터로 만들어지기 때문이다. 트랙 이름을 못 찾으면 S20처럼 "(id) · 트랙 데이터 없음".

### 건드릴 파일
- 위 새 파일, `app/(find)/find/page.tsx`, `app/(plan)/plan/page.tsx` (링크 한 줄)
- `tests/db/publicRoadmapView.test.ts` (새)

### 완료 조건
- [ ] 테스트: 이름 40자 경계와 이모지 / 교과 학점을 학교 데이터에서 가져옴 / 못 찾은 교과가 지워지지 않음 / 완료·메모·5년 계획이 빈 값 / 원본을 바꾸지 않음 / 계절학기
- [ ] 개발 서버에서 로그인 없이: 목록 → 필터 → 보기 → 가져오기 → S21에서 편집, 목록으로 돌아오면 가져간 수 +1, 다시 가져오면 그대로
- [ ] 개발 서버에서 로그인: 내 로드맵 공개 → 목록에 보임 → 공개 취소 → 사라짐
- [ ] 키보드만으로 필터·가져오기·신고가 됨, 375px에서 가로 스크롤 없음, PR에 화면 사진
- [ ] lint·typecheck·test·build 통과

---

## 건드리면 안 되는 파일 (공통)
- `data/rules/**`, `lib/roadmap/**`·`lib/rules/**`·`lib/data/**`·`components/roadmap/**` (import만)
- 이미 있는 마이그레이션, `app/page.tsx`, `app/me/**`, `app/admin/**`
- `package.json`, 설정 파일, `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`

## 필요한 데이터
- `data/rules/tracks.csv`·`courses.csv`. 아직 main에 없다 (PENDING P-01). 그동안은 개발 서버의 테스트용 가짜 데이터로 확인하고, 실제 데이터 확인은 PR에 남은 일로 적는다.
- 데이터 필요: 입학년도별 교육과정. `courses.csv` 에 입학년도 열이 없어 "내 입학년도 교육과정에 없는 과목"은 지금 판단할 수 없다. 현재 교육과정 데이터에 있는지만 본다.

## 하지 말 것
- 기존 테이블에 남이 읽는 RLS 정책 추가, 서비스 키 사용
- 가져간 사람·신고한 사람 기록, 신고 글 입력칸
- 관리자 숨기기 화면(T-034), 비교 집계(T-039), 예시 계정에 데이터 넣기(T-037 2부)
- 학교 규정·과목·학점 지어내기, 패키지 추가, 범위 밖 리팩터링

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
