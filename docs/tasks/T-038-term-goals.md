# 작업지시서 T-038: 학기 목표 한 줄 (비공개)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-03 작성. 결정: 임솔 2026-12-03 (`docs/DECISIONS.md`, `docs/PENDING.md` P-06 (a), 학교 LMS 예시 비교 `docs/LMS_EXAMPLE_GAP.md`).
> **12/15 이후 시작한다.** 12/14 수립 마감·12/16 사용성 테스트 빌드를 흔들지 않기 위해서다.

## 담당
- 지시서 작성: Claude
- PR 2개, 순서대로
  - **1부** `feat/T-038-term-goals-local` — 구현: 2junewoo(Claude·Codex), 확인: kyu0lee(리뷰 순환), 추가 리뷰어: 임솔 (저장소 형식이 2부 서버 저장에 그대로 들어가므로)
  - **2부** `feat/T-038-term-goals-db` — 구현: 임솔 담당(Codex), 확인: 2junewoo(리뷰 순환). **`supabase/` 변경이라 kyu0lee Code Owner 승인 뒤 merge**
- 선행: 1부 ← T-006 2부(S21 편집 화면) merge. 2부 ← 1부 merge, T-028 1·2부(#47·#48) merge

## 목표 (한두 문장)
학생이 로드맵의 학기 칸마다 "이번 학기 목표"를 한 줄 적어 두고, S21·S30·홈·상담 자료에서 다시 본다. 이 글은 **항상 비공개**다 (공개 로드맵에 보이지 않음).

## 배경
- 학교 'AI LMS 메인 화면 예시'의 '이번 학기 목표' 한 줄을 길잡이 로드맵에 붙인다.
- 자유 글이라 개인정보가 섞일 수 있어, 졸업 후 5년 계획(확정 19)과 같은 이유로 비공개로 정했다 (SCREENS 확정 21).

## 정한 것
- 형식: 로드맵마다 `termGoals`: 학기 키(`TERM_ORDER`, 계절 학기 포함) → 글 한 줄. **빈 글은 저장하지 않는다** (키를 지움).
- 글 규칙: 앞뒤 공백 제거, **60자 이하**(글자 단위, 이모지 안 깨짐), 줄바꿈·제어 문자 없음. 60자는 학교 규정이 아니라 화면 한 줄에 들어가게 우리가 정한 값이다.
- **기본값은 빈 객체**. 이 기기에 이미 저장된 `version: 1` 데이터가 `termGoals` 없이도 그대로 읽혀야 한다 → 저장 형식 버전을 올리지 않는다.
- 비공개: 공개용 변환(T-029)·사용 기록(T-033)·AI(T-009)에 넣지 않는다. 복사하기(T-028 3부)는 내 로드맵 복사라 함께 복사한다. 공개 로드맵을 가져오기(T-029)할 때는 원본에 없으므로 빈 값이다.

---

## 1부 — 형식 + S21 입력 (2junewoo)

### 해야 할 일
1. `lib/roadmap/schema.ts`: `roadmapSchema` 에 `termGoals` (위 '정한 것'). `z.input` 기준으로 없어도 통과하고 `{}` 로 채워진다.
2. `lib/roadmap/ops.ts`: `setTermGoal(roadmap, term, text)` 순수 함수 — 글 정리(공백 제거), 빈 글이면 키 삭제, 61자 이상이면 `RoadmapStorageError("invalid")` 가 아니라 **입력 단계에서 막을 수 있게** 결과에 오류를 돌려준다 (기존 ops 오류 방식을 따른다).
3. S21 학기 칸 머리(학기 이름·학점 합계 옆 또는 아래)에 한 줄 입력. 자리 글: "이번 학기 목표 (나만 보여요)". 바꾸면 기존 저장 흐름(바로 저장, 저장 상태 표시)으로 저장. 휴대폰 폭 375px에서 칸 안에 들어가게.
4. `localRepository`: 바꿀 것 없음을 테스트로 확인 (v1 옛 데이터 → `termGoals: {}`).

### 건드릴 파일
- `lib/roadmap/schema.ts`, `lib/roadmap/ops.ts`, `components/roadmap/**` 중 학기 칸 머리 컴포넌트
- `tests/roadmap/**`

### 완료 조건
- [ ] `termGoals` 없는 v1 저장값을 읽으면 `{}` 로 채워지고 다시 저장해도 다른 값이 바뀌지 않는다
- [ ] 60자 통과 · 61자 거절 · 이모지 포함 60자 통과 · 공백만 → 키 삭제 · 줄바꿈 거절 테스트
- [ ] S21에서 1-1 목표를 적고 새로고침해도 남는다. 다른 학기에는 영향 없음
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과

---

## 2부 — 서버 저장 (임솔 담당, Codex)

### 해야 할 일
1. 새 마이그레이션 `supabase/migrations/2026121X000000_term_goals.sql`
   - **새 테이블 `term_goals`** (`roadmaps` 에 열을 더하지 않는다): `roadmap_id uuid primary key references roadmaps(id) on delete cascade`, `owner_id uuid not null default auth.uid()`, `goals jsonb not null default '{}'`, `updated_at`.
   - 이유: T-029가 `roadmaps` 의 공개 행을 남에게 읽게 할 것이므로, 비공개 글을 같은 행에 두면 열 하나만 잘못 골라도 샌다. 5년 계획(`five_year_plans`)과 같은 방식으로 **주인만 읽고 쓰는 RLS**를 건다.
   - 체크: `jsonb_typeof(goals) = 'object'`, 크기 상한(예: `octet_length(goals::text) <= 4096`). 키·글 형식은 앱에서 zod로 검사한다.
   - 권한: `anon` 없음. `authenticated` 는 자기 행만 select·insert·update·delete. 주인 확인은 `five_year_plans` 정책과 같은 모양(로드맵 주인이 나인지)으로.
2. `lib/db/rowMapping.ts`: 행 ↔ `termGoals` 변환. 행이 없으면 `{}` (T-028 1부의 '계획 줄 없으면 빈 계획'과 같은 방식).
3. `lib/db/supabaseRepository.ts`: 저장·읽기·목록에 `term_goals` 를 같이 쓰고 읽는다. 목록은 지금처럼 요청 수가 로드맵 수에 비례하지 않게 `in` 한 번으로.
4. 메모리 저장소(T-036)·API(T-028 2부)·apiRepository: 형식이 그대로 지나가는지 테스트로 확인.
5. `docs/SUPABASE.md` 테이블 목록에 한 줄.
6. S21 목표 입력의 **로그인 상태 숨김을 뺀다** (`components/roadmap/RoadmapEditor.tsx` 의 `goalEditable`). 1부는 서버 저장이 없어 로그인 상태에서 적으면 사라지므로 숨겨 두었다 (2026-12-12).

### 건드릴 파일
- `supabase/migrations/` 새 파일 1개 (기존 마이그레이션은 고치지 않는다)
- `lib/db/rowMapping.ts`, `lib/db/supabaseRepository.ts`, `tests/db/**`, `docs/SUPABASE.md`, `components/roadmap/RoadmapEditor.tsx` (숨김 조건 한 줄)

### 완료 조건
- [ ] 가짜 클라이언트 테스트: 저장 → 읽기에 목표가 그대로, 행 없는 로드맵은 `{}`, 다른 학생의 로드맵 id로는 읽기·쓰기 안 됨
- [ ] 마이그레이션을 읽고 확인: RLS 켜짐, `anon` 권한 없음, 공개 로드맵 정책이 이 테이블을 열지 않음
- [ ] 실제 DB 확인 목록(T-028 지시서)에 "다른 학생 계정으로 `term_goals` select → 0행" 추가
- [ ] PR 설명에 kyu0lee 승인 요청 (Code Owner)
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과

---

## 표시하는 곳 (각 담당 작업에 들어감, 이 지시서 범위 아님)
| 화면 | 작업 (담당) | 보여 줄 것 |
|---|---|---|
| S30 이번 학기 현황 | T-030 (2junewoo) | 맨 위에 대표 로드맵의 이번 학기 목표 |
| S00 홈 | T-021 (2junewoo) | 대표 로드맵의 이번 학기 목표 한 줄 (있을 때만) |
| S31 상담 자료 | T-031 (kyu0lee) | 학기별 표의 학기 이름 옆에 목표 |

## 건드리면 안 되는 파일
- `data/rules/**`, `package.json`, 설정 파일, `AGENTS.md`, `CLAUDE.md`, `.github/**`
- 공개 로드맵·사용 기록·AI 코드 (목표 글을 넣지 않는다)

## 하지 말 것
- 목표 글을 공개 로드맵, 사용 기록, AI 요청, 관리자 화면에 넣기
- AI로 목표 문장 추천하기
- 저장 형식 버전 올리기 (기본값으로 해결)

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (테스트 개수, 네 명령의 마지막 출력 줄)
- 막힌 점·사람이 결정해야 할 점
