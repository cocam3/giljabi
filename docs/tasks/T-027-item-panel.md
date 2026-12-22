# 작업지시서 T-027: 로드맵 편집 ② (항목 추가 패널 + 졸업 후 5년 계획)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 크기가 커서 **다섯 PR**로 나눈다. 1부(패널 틀 + 교과 탭 + 기타 과목) → 2부(비교과·학사제도·교외활동 탭) → 3부(졸업 후 5년 계획 탭) → 4부([부족한 것만 보기]) → 5부(패널에서 칸으로 끌기).
> 1~3부는 새 패키지도 새 데이터도 없이 할 수 있다. **4부는 T-007 결과 타입이 main에 들어온 뒤, 5부는 T-006 3부(드래그)가 끝난 뒤에 시작한다.**
> 12/16 사용성 테스트에 꼭 필요한 것은 1~3부다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환). **5부는 임솔 추가** (T-006 3부 드래그 영역을 같이 씀)
- 브랜치: 1부 `feat/T-027-panel-course`, 2부 `feat/T-027-panel-others`, 3부 `feat/T-027-five-year`, 4부 `feat/T-027-shortage-filter`, 5부 `feat/T-027-panel-drag`
  - 1부는 T-006 2부 `feat/T-006-editor` 위에서 시작한다. 뒤 부는 앞 부 브랜치 위에서 이어 간다.
- 선행 작업: T-004 (merge 됨), T-005 (PR #29), **T-006 2부** (아직 구현 전)
- 마감: 12/14 수립 마감 안. 1부 12/11, 2부 12/12, 3부 12/13 제안. 4·5부는 선행 작업이 끝나는 대로.

## 목표 (한두 문장)
학생이 로드맵 편집 화면에서 넣을 학기를 고르고 교과·기타 과목·비교과·학사제도·교외활동을 버튼 한 번으로 넣는다. 졸업 후 5년 계획을 연도별로 적는다.
T-006까지는 항목이 생기는 길이 권장 과목 미리 채우기 하나였다. 이 작업이 끝나면 학생이 원하는 항목을 직접 넣을 수 있다.

## 배경
- `docs/SCREENS.md` 6장 S21 '항목 추가 패널'과 '졸업 후 5년 계획', 2장 확정 10(기타 과목은 과목명·학점만, 총 학점에만 셈)·19(5년 계획은 항상 비공개), 7장 저장, 9장 데이터 필요.
- **항목 형식은 T-004 `lib/roadmap/schema.ts` 의 `roadmapItemSchema` 그대로다. 바꾸지 않는다.** 폼의 입력 칸은 아래 표에 있는 것만 만든다.

  | 종류 `kind` | 화면 이름 | 넣는 값 |
  |---|---|---|
  | `course` | 교과 | `courseCode`, `courseName`, `credits`, `trackId` (모두 `courses.csv` 행에서) |
  | `otherCourse` | 기타 과목 | `name`, `credits` (학생 입력) |
  | `extracurricular` | 비교과 | `name` (학생 입력). `programId` 는 비교과 목록 데이터가 없어 넣지 않는다 |
  | `academic` | 학사제도 | `name`, 마이크로디그리면 `mdId` |
  | `external` | 교외활동 | `category`(어학시험·자격증·인턴·대외활동·기타), `name` |

  - 공통: `id`(화면에서 `crypto.randomUUID()`), `term`, `completed: false`, `memo`(200자 이하, 선택)
- **글자 수·학점 범위는 T-026 DB 테이블(`supabase/migrations`)에 맞춘다** (`docs/DECISIONS.md` 2026-11-29). 이 기기 스키마에는 상한이 없지만 나중에 계정에 올릴 때 걸리지 않게 폼에서 같은 값으로 막는다.
  - 이름 1~100자, 메모 200자 이하, 학점 0 이상 99.9 이하·소수 한 자리까지 (`numeric(3,1)`)
- 넣기는 T-004 `addItem(roadmap, input)` 하나로 한다. 같은 과목 코드 교과가 이미 있으면 `{ ok: false, reason: "duplicate", existingTerm }` 을 준다. 교과가 아닌 종류는 같은 이름을 막지 않는다.
- 5년 계획은 T-004 `updateFiveYearPlan(roadmap, yearIndex, entry)` 로 저장한다. `entry` = `{ chips, text }`. 칩은 `자격증·시험·대학원·취업·이직` 다섯 개이고 글은 500자 이하다.
- **T-006 2부 파일 이름은 T-006 지시서 기준이다.** 이 지시서를 쓸 때 2부는 아직 구현 전이다. 2부가 merge된 뒤 실제 파일 이름·props가 다르면 실제 코드를 따른다. 저장·되돌리기 알림·저장 상태 표시는 2부가 만든 것을 그대로 쓴다. 새로 만들지 않는다.
- T-006 '1·2·3부 공통 규칙'을 그대로 따른다 (학교 데이터는 서버에서 읽어 넘기기, 저장소는 `useRoadmapRepository` 한 곳, 판단 로직은 순수 함수 + vitest, 쉬운 문구, 375px, 접근성, Next.js 16 문서 먼저 읽기).

## 1~5부 공통 규칙
- **넣는 길은 버튼이다.** 패널 위에서 **넣을 학기**를 고르고 목록·폼의 [넣기]를 누르면 그 학기 칸 끝에 들어간다. 휴대폰에서도 같은 방법이다. 끌어서 넣기는 5부에서 더하는 두 번째 길이다.
- **넣을 학기**
  - 고를 수 있는 칸 = 지금 화면에 보이는 칸 (T-006 2부 `visibleTermsWithItems` 결과와 같다. 계절 칸이 꺼져 있으면 정규 8칸 + 항목이 들어 있어 보이는 계절 칸)
  - 처음 값: 기본 정보가 있으면 지금 학기(`termStatus` 가 `current` 인 칸), 없으면 `1-1`
  - 학기 칸마다 [＋ 추가] 버튼을 둔다. 누르면 패널이 열리고 넣을 학기가 그 칸으로 바뀐다.
  - 넣을 학기는 화면 상태일 뿐이다. 저장하지 않는다.
- **패널 자리** (2026-12-03 2junewoo 확인, `docs/DECISIONS.md`)
  - 1024px(`lg`) 이상은 학기 칸 오른쪽에 붙은 칸, 그보다 좁으면 아래에서 올라오는 창이다. 768~1023px 에서 옆에 붙이면 학기 칸이 너무 좁아진다.
  - 패널은 **처음에 닫혀 있다.** 어느 폭에서든 [＋ 항목 추가] 버튼이나 학기 칸의 [＋ 추가]로 열고 [닫기]·Esc 로 닫는다. 넣은 뒤에도 패널은 열어 둔다 (이어서 넣기 쉽게).
  - 학기 칸 격자: 768px(`md`) 이상 한 줄 2칸, 1024px(`lg`) 이상 한 줄 4칸. **패널이 열려 있는 동안은 1024px 이상에서도 한 줄 2칸**이다. 그보다 좁으면 세로 한 줄.
- **넣은 뒤 알림**: "○○을 1학년 1학기에 넣었어요 [되돌리기]" (T-006 2부의 뺀 뒤 알림과 같은 모양·같은 5초)
- **입력 검사·목록 계산은 `lib/roadmap/panel.ts` 순수 함수**로 두고 `tests/roadmap/panel.test.ts` 로 테스트한다. 오류 문구는 화면에 그대로 띄울 한국어다. 검사 결과 모양은 T-006 1부 `validateNewRoadmapInput` 과 같게 `{ ok: true; value } | { ok: false; errors }` 로 한다.
- 학교 데이터가 없어도(`loadRules()` 실패) 패널은 열린다. 교과 탭과 학사제도 탭의 목록 자리에 "아직 학교 데이터가 없어요"를 보여 주고 직접 입력하는 폼(기타 과목·비교과·학사제도 이름·교외활동)은 그대로 쓸 수 있다.

---

## 1부: 패널 틀 + 교과 탭 + 기타 과목 (`feat/T-027-panel-course`)

### 해야 할 일
1. **패널 틀** — `components/roadmap/AddPanel.tsx` (클라이언트)
   - 맨 위: 넣을 학기 고르기(`<select>` 또는 버튼 목록, 이름은 `termLabel`)
   - 탭 4개: 교과 / 비교과 / 학사제도 / 교외활동. 1부에서는 교과 탭만 채우고 나머지 세 탭은 "준비 중"으로 둔다 (2부에서 채움).
   - 탭은 `role="tablist"`·`role="tab"`·`role="tabpanel"` 과 화살표 키 이동을 붙인다.
2. **편집기에 붙이기** — `components/roadmap/RoadmapEditor.tsx`, `TermCell.tsx` (T-006 2부 파일)
   - `RoadmapEditor` 가 넣을 학기와 패널 열림 상태를 갖는다. 넣기 처리(`addItem` → 저장 → 알림)도 여기 한 곳에 둔다. 5부가 같은 함수를 끌어 놓기에서 부른다.
   - `TermCell` 에 [＋ 추가] 버튼. `aria-label` 은 "1학년 1학기에 항목 추가" 처럼 칸 이름을 넣는다.
3. **교과 탭** — `components/roadmap/CourseTab.tsx`
   - 목록은 `coursePanelRows(courses, roadmap, { targetTerm, query })` 결과를 그대로 그린다.
     - 묶음 두 개: 1트랙 교육과정, 2트랙 교육과정 (2트랙이 `null` 이면 1트랙만). 묶음 제목에 트랙 이름.
     - 한 트랙 안에서 같은 과목 코드 행이 여럿이면 처음 행 하나만 (T-005와 같은 규칙)
     - 순서: 넣을 학기와 권장 학기(`${year}-${semester}`)가 같은 과목 먼저 → 나머지는 권장 학기 순(`TERM_ORDER`) → 같은 학기는 `courses` 배열 순서. 넣을 학기가 계절 칸이면 '같은 과목 먼저'가 없다.
     - `query` 가 있으면 과목 이름 또는 과목 코드에 그 글자가 들어간 행만 (영문 대소문자 구분 없음, 앞뒤 공백 무시)
   - 행마다: 과목 이름, 이수구분(짧게 + `title` 풀이), 학점, 권장 학기("2학년 1학기 권장"), 넣을 학기와 같으면 "이 학기 권장" 표시
   - 이미 로드맵에 있는 과목은 [넣기] 대신 "○학년 ○학기에 있어요"
   - 두 트랙 교육과정에 모두 있는 과목은 두 묶음에 다 보이고 "두 트랙 공통" 표시. 어느 묶음에서 넣든 `trackId` 는 그 묶음의 트랙이다. 한 번 넣으면 두 묶음 모두 "있어요"로 바뀐다.
   - [넣기] → `courseRowToItemInput(row, targetTerm, id)` → `addItem`. `duplicate` 가 돌아오면 "이미 ○학년 ○학기에 있어요"
   - 맨 위에 검색 칸 하나("과목 이름이나 코드로 찾기")
   - 트랙 교육과정 데이터가 없으면 그 묶음 자리에 "이 트랙 교육과정 데이터가 아직 없어요"
   - **"이번 학기 개설" 표시는 넣지 않는다** (개설 과목 데이터 없음, SCREENS 9장 2).
4. **기타 과목 추가** — `components/roadmap/OtherCourseForm.tsx`
   - 교과 탭 아래 [목록에 없는 과목 추가] 를 누르면 펼쳐진다.
   - 입력: 과목 이름(1~100자), 학점(0 이상 99.9 이하, 소수 한 자리까지)
   - 안내 한 줄: "목록에 없는 과목은 총 학점에만 더해요. 전공 학점에는 들어가지 않아요." (확정 10)
   - 검사 `validateOtherCourseInput({ name, credits })` — `credits` 는 입력 칸의 글자 그대로 받아 숫자로 바꾼다. 빈 값·숫자 아님·음수·99.9 초과·소수 둘째 자리 이상을 각각 거른다.
   - [넣기] → `kind: "otherCourse"` 로 `addItem`

### 테스트 (1부) — `tests/roadmap/panel.test.ts` (새)
- `coursePanelRows`
  - 1트랙만 / 1·2트랙 / 2트랙 `null`
  - 다른 트랙 행은 안 나옴
  - 같은 트랙 같은 코드 행 둘 → 하나
  - 넣을 학기 `2-1` → 권장 `2-1` 과목이 맨 앞, 나머지는 `TERM_ORDER` 순
  - 넣을 학기 `1-S` → 권장 학기 순 그대로
  - 이미 로드맵에 있는 과목 → 있는 학기가 함께 나옴 (다른 트랙 묶음의 같은 코드에도)
  - 두 트랙에 모두 있는 과목 → 두 묶음에 나오고 공통 표시
  - `query`: 이름 일부 / 코드 일부 / 대소문자 / 공백만 = 전체 / 맞는 것 없음 = 빈 배열
  - 트랙 행이 하나도 없음 → 그 묶음은 데이터 없음 표시
- `courseRowToItemInput` 결과를 `addItem` 에 넣으면 성공하고 같은 것을 다시 넣으면 `duplicate`
- `validateOtherCourseInput`: 정상(3, 0, 0.5, 99.9) / 이름 빈 값·공백만 / 이름 101자 / 학점 빈 값 / 글자 / 음수 / 100 / 1.25
- 과목·트랙은 `FAKE-` 로 시작하는 가짜 값만

### 건드릴 파일 (1부)
- `components/roadmap/AddPanel.tsx`·`CourseTab.tsx`·`OtherCourseForm.tsx` (새)
- `components/roadmap/RoadmapEditor.tsx`·`TermCell.tsx`
- `lib/roadmap/panel.ts`(새), `lib/roadmap/index.ts`(export 추가), `tests/roadmap/panel.test.ts`(새)

파일이 지시서 기준(5개 안팎)보다 많다. 한 화면에 붙는 작은 컴포넌트라 한 PR로 한다. Codex가 한 번에 끝내기 어려우면 1~3번(패널 틀·편집기에 붙이기·교과 탭)과 그 테스트를 먼저 끝내고 보고한다.

---

## 2부: 비교과·학사제도·교외활동 탭 (`feat/T-027-panel-others`, 1부 브랜치 위)

### 해야 할 일
1. **비교과 탭** — `components/roadmap/ExtracurricularTab.tsx`
   - 입력: 이름(1~100자) + [넣기] → `kind: "extracurricular"`. `programId` 는 넣지 않는다.
   - 안내: "비교과 프로그램 목록 데이터가 아직 없어 이름을 직접 적어요. 비교과 포인트는 계산하지 않아요."
   - 포인트 입력 칸을 만들지 않는다 (스키마에 없음, 규정 데이터 없음).
2. **학사제도 탭** — `components/roadmap/AcademicTab.tsx`
   - 서버 페이지가 `microDegrees` 를 더 넘긴다 (`app/(plan)/plan/[roadmapId]/page.tsx`).
   - 위쪽: 마이크로디그리 목록 = `microDegreeGroups(microDegrees)` 결과
     - `md_id` 로 묶는다. 묶음마다 이름, 종류(`type` 값 그대로), `needs_application` 이 `true` 면 "신청이 필요해요", 과목 묶음(`course_name` + 학점, 데이터 순서), 출처 링크(`source`)와 기준일(`as_of`)
     - 이름·종류·신청 필요·출처·기준일은 그 묶음의 **첫 행** 값을 쓴다. 같은 `md_id` 인데 이름·종류·신청 필요가 행마다 다르면 값을 고르거나 고치지 않고 묶음에 `inconsistent: true` 를 달아 화면에 "데이터 확인 필요"를 보여 준다 (데이터는 kyu0lee가 고친다).
     - **과목 묶음은 보여 주기만 한다.** 필요 학점 합계·"○과목 중 ○과목" 같은 숫자를 계산해 보여 주지 않는다 (데이터에 그 규정이 없다).
     - [넣기] → `kind: "academic"`, `name` = 마이크로디그리 이름, `mdId` = `md_id`
     - 같은 `mdId` 항목이 로드맵에 이미 있으면 [넣기] 옆에 "○학년 ○학기에 있어요"를 보여 준다. 막지는 않는다.
   - 아래쪽: 그 밖의 제도 직접 입력 — 이름(1~100자, 예시 문구는 SCREENS에 있는 "교환학생" 하나만) + [넣기] → `kind: "academic"`, `mdId` 없음
   - 마이크로디그리 데이터가 없으면 위쪽 자리에 "마이크로디그리 데이터가 아직 없어요". 아래쪽 폼은 그대로.
3. **교외활동 탭** — `components/roadmap/ExternalTab.tsx`
   - 입력: 종류(어학시험·자격증·인턴·대외활동·기타 중 하나, 필수), 이름(1~100자), 메모(200자 이하, 선택) + [넣기] → `kind: "external"`
4. 검사 함수 — `lib/roadmap/panel.ts` 에 더하기
   - `validateNameInput({ name })` (비교과·학사제도 직접 입력), `validateExternalInput({ category, name, memo })`
   - 빈 메모는 `memo` 를 넣지 않는다 (`undefined`).

### 테스트 (2부) — `tests/roadmap/panel.test.ts` 에 더하기
- `microDegreeGroups`: 한 `md_id` 여러 행 → 묶음 하나에 과목 여럿 / `md_id` 둘 → 묶음 둘, 데이터 순서 유지 / 빈 배열 / 같은 `md_id` 인데 이름(또는 종류·신청 필요)이 다른 행 → 첫 행 값 + `inconsistent: true`
- `validateNameInput`: 정상 / 빈 값 / 공백만 / 100자 / 101자
- `validateExternalInput`: 정상 / 종류 없음 / 종류가 목록에 없음 / 메모 200자 / 201자 / 빈 메모 → `memo` 없음
- 검사 통과 값을 `addItem` 에 넣으면 세 종류 모두 성공

### 건드릴 파일 (2부)
- `components/roadmap/ExtracurricularTab.tsx`·`AcademicTab.tsx`·`ExternalTab.tsx` (새), `AddPanel.tsx`
- `app/(plan)/plan/[roadmapId]/page.tsx`, `components/roadmap/RoadmapEditor.tsx` (`microDegrees` 넘기기)
- `lib/roadmap/panel.ts`, `lib/roadmap/index.ts`, `tests/roadmap/panel.test.ts`

---

## 3부: 졸업 후 5년 계획 탭 (`feat/T-027-five-year`, T-006 3부 `feat/T-006-drag` 위)

### 해야 할 일
1. **화면 탭** — `components/roadmap/RoadmapEditor.tsx`
   - 달성률 자리 아래에 탭 두 개: **학기 로드맵** / **졸업 후 5년 계획**. 기본은 학기 로드맵.
   - 5년 계획 탭에서는 학기 칸과 항목 추가 패널을 숨긴다.
2. **5년 계획** — `components/roadmap/FiveYearPlanTab.tsx`
   - 칸 5개: "졸업 후 1년" ~ "졸업 후 5년" (`fiveYearPlan[0]` ~ `[4]`)
   - 칸마다: 종류 칩 5개(자격증·시험·대학원·취업·이직, 여러 개 켤 수 있는 버튼, `aria-pressed`), 자유 글(여러 줄, 500자 이하, 남은 글자 수 표시)
   - 맨 위 안내: "이 계획은 나만 볼 수 있어요. 로드맵을 공개해도 보이지 않아요." (확정 19)
   - 저장: 칩은 누르면 바로, 글은 입력 칸에서 나갈 때(blur) `updateFiveYearPlan` → 저장. 저장 상태 표시는 2부 것을 쓴다.
   - 연도(예: 2031년)를 계산해 보여 주지 않는다. 졸업 연도 데이터가 없다.
3. 순수 함수 — `lib/roadmap/panel.ts` 에 더하기
   - `toggleChip(chips, chip)` → 있으면 빼고 없으면 `chipSchema` 순서대로 넣은 새 배열
   - `validateFiveYearText(text)` → 500자 이하 (앞뒤 공백을 뺀 길이, 스키마와 같게)

### 테스트 (3부) — `tests/roadmap/panel.test.ts` 에 더하기
- `toggleChip`: 켜기 / 끄기 / 순서가 늘 같음 / 원래 배열을 바꾸지 않음
- `validateFiveYearText`: 빈 값 허용 / 500자 / 501자
- `toggleChip` 결과로 `updateFiveYearPlan` 을 부르면 오류가 없다

### 건드릴 파일 (3부)
- `components/roadmap/FiveYearPlanTab.tsx`(새), `RoadmapEditor.tsx`
- `lib/roadmap/panel.ts`, `lib/roadmap/index.ts`, `tests/roadmap/panel.test.ts`

---

## 4부: [부족한 것만 보기] (`feat/T-027-shortage-filter`) — T-007 결과 타입이 main에 들어온 뒤

- 교과 탭 위에 스위치 [부족한 것만 보기]. 켜면 부족한 이수구분(전공기초·전공필수·전공선택)의 과목만 보여 준다.
- **무엇이 부족한지는 T-007(kyu0lee) 판정 결과로만 정한다.** T-005 `CreditSummary` 에는 합계만 있고 필요 학점이 없다. 필요 학점을 여기서 계산하거나 T-007 타입을 대신 만들지 않는다.
- T-007 결과 타입이 정해지면 이 절에 `coursePanelRows` 에 넘길 값과 테스트를 채워 지시서를 고친 뒤 시작한다. 그 전에는 스위치를 화면에 두지 않는다.

## 5부: 패널에서 칸으로 끌기 (`feat/T-027-panel-drag`, 3부 브랜치 위)

> 2026-12-04 3부 구현을 보고 채움. T-006 3부(#50)와 3부가 `RoadmapEditor` 에 둔 것을 그대로 쓴다. 새 패키지는 없다.

### 해야 할 일
1. **끌 수 있는 것**
   - 교과 탭의 과목 행 가운데 아직 로드맵에 없는 것 (`existingTerm` 이 없는 행), 학사제도 탭의 마이크로디그리 묶음.
   - 직접 입력 폼(기타 과목·비교과·그 밖의 제도·교외활동)은 끌기 대상이 아니다 (입력 뒤 [넣기]).
   - 이미 로드맵에 있는 과목 행에는 손잡이를 그리지 않는다.
2. **손잡이** — `components/roadmap/CourseTab.tsx`, `AcademicTab.tsx`
   - 행마다 손잡이를 둔다 (`components/roadmap/NewItemHandle.tsx`, `@dnd-kit/core` `useDraggable`). 끄는 값 `NewItemDragData`(`lib/roadmap/panel.ts`): 과목은 `{ kind: "new", source: "course", row, displayName }`, 마이크로디그리는 `{ kind: "new", source: "microDegree", name, mdId, displayName }`. 항목 입력(id·학기)은 놓을 때 만든다.
   - **손잡이는 마우스·터치 전용이다.** 버튼이 아닌 `span` 에 `aria-hidden` 을 주고 `useDraggable` 의 `attributes`(role·tabIndex)를 붙이지 않는다. 키보드 포커스가 가지 않고 키보드 드래그도 없다. 키보드·낭독기는 [넣기] 버튼을 쓴다 (버튼이 기본 길이다, `docs/DECISIONS.md` 2026-12-02).
   - 패널이 옆 칸으로 붙는 폭(1024px 이상)에서만 손잡이를 그린다. 아래에서 올라오는 창에서는 그리지 않는다 (창이 칸을 가린다).
3. **놓기** — `components/roadmap/RoadmapEditor.tsx` 의 `finishDrag` "새 항목 넣기 분기 자리"
   - 놓은 곳 계산: `lib/roadmap/view.ts` 에 `newItemDropTarget(roadmap, over)` → `{ toTerm, toIndex } | null`. 항목 카드 위면 그 카드 자리(그 카드 앞), 학기 칸 빈 곳이면 칸 끝, 칸 밖이면 `null`(아무 일도 없음).
   - 넣기: `lib/roadmap/panel.ts` 에 `addItemAt(roadmap, input, toIndex)` → `addItem` 뒤 끝이 아니면 `moveItem`. **저장은 한 번**이다.
   - 같은 과목이 이미 있으면 버튼으로 넣을 때와 같은 글("이미 ○학년 ○학기에 있어요")을 보여 주고 넣지 않는다.
   - 넣은 뒤 알림·[되돌리기]·저장 실패 글은 버튼으로 넣을 때와 같다. 저장이 실패하면 "넣었어요" 알림을 띄우지 않는다.
   - 끌어 넣어도 '넣을 학기' 값은 바뀌지 않는다.
4. **칸 표시** — `components/roadmap/TermCell.tsx`: 새 항목을 끌고 있을 때도 놓일 칸에 테두리 표시를 한다 (T-006 3부와 같은 표시).
5. 졸업 후 5년 계획 탭에서는 학기 칸과 패널이 없으므로 끌기도 없다.

### 테스트 (5부)
- `tests/roadmap/view.test.ts` — `newItemDropTarget`: 카드 위 → 그 카드의 칸·순번 / 빈 칸 → 칸 끝(0) / 항목 있는 칸의 빈 곳 → 칸 끝 / 없는 항목 id → `null` / `over` 가 `null` → `null`
- `tests/roadmap/panel.test.ts` — `addItemAt`: 칸 끝 / 칸 가운데(앞뒤 순서 확인) / 맨 앞 / 같은 과목 코드 → `{ ok: false, reason: "duplicate" }` 이고 원래 로드맵은 그대로 / 다른 학기 항목 순서는 그대로 / 결과가 `roadmapSchema` 로 다시 읽힘

### 건드릴 파일 (5부)
- `components/roadmap/NewItemHandle.tsx`(새), `CourseTab.tsx`, `AcademicTab.tsx`, `RoadmapEditor.tsx`, `TermCell.tsx`
- `lib/roadmap/view.ts`(함수 하나 더하기. 이 부만 예외), `panel.ts`, `index.ts`, `tests/roadmap/view.test.ts`, `panel.test.ts`

### 완료 조건 (5부)
- [ ] 1024px 이상에서 과목 행·마이크로디그리 묶음을 끌어 학기 칸에 놓으면 그 자리에 들어가고 저장된다. 새로고침 뒤에도 남는다.
- [ ] 이미 있는 과목은 끌 수 없다. 칸 밖에 놓으면 아무 일도 없다.
- [ ] 저장이 실패하면 칸에 들어가지 않고 "넣었어요" 알림이 뜨지 않는다.
- [ ] 1024px 미만(아래 창)에서는 손잡이가 없고 [넣기] 버튼은 그대로 된다.
- [ ] T-006 3부의 항목 옮기기(마우스·터치·키보드)가 그대로 된다.

---

## 건드리면 안 되는 파일 (1~5부 공통)
- `data/rules/**` (기획 담당 관리)
- `lib/data/**` (import만. 클라이언트 컴포넌트는 `@/lib/data/schemas` 의 타입만)
- `lib/roadmap/schema.ts`·`repository.ts`·`localRepository.ts`·`ops.ts`·`terms.ts`·`profileForm.ts` (import만. 고쳐야 하면 멈추고 알린다)
- `lib/roadmap/view.ts`·`prefill.ts` (T-006. import만. 같이 써야 할 함수가 있으면 옮기지 말고 import. 5부의 `newItemDropTarget` 더하기만 예외)
- `lib/rules/**` (T-005·T-007. import만)
- `app/(find)/**`, `app/(guard)/**`, `app/me/**`, `app/page.tsx`, `app/layout.tsx`, `app/api/**`, `app/globals.css`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json`, `vitest.config.mts`, `eslint.config.*`
- `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`, `supabase/**`, `tests/fixtures/**`

## 필요한 데이터
- `courses.csv` (교과 탭), `tracks.csv` (묶음 제목), `micro_degrees.csv` (학사제도 탭). 지금 `data/rules/` 에 없다.
  - 없어도 패널은 열리고 직접 입력 폼은 동작한다. 빌드·CI가 깨지지 않는다.
- **아직 없는 데이터 (SCREENS 9장, 12/08 결정 뒤 T-035)**: 비교과 프로그램 목록과 포인트, 학기별 개설 과목, 학기 최대 신청 학점.
  - 이번에는 쓰지 않는다. 담을 열이나 파일을 이 작업에서 제안하지 않는다. 데이터가 생기면 비교과 탭 목록과 "이번 학기 개설" 표시를 따로 지시서로 낸다.

## 완료 조건
- [ ] (1부) 넣을 학기를 고르고 교과 [넣기]를 누르면 그 칸에 들어가고 학기 학점 합계가 바뀐다. 같은 과목은 두 번 들어가지 않고 있는 학기를 알려 준다.
- [ ] (1부) 기타 과목을 과목 이름·학점으로 넣으면 총 학점에만 더해진다 (T-005 `otherCourses`).
- [ ] (2부) 비교과·학사제도(마이크로디그리 고르기와 직접 입력)·교외활동을 넣을 수 있다. 마이크로디그리 과목 묶음이 보인다.
- [ ] (3부) 5년 계획 칩과 글이 저장되고 새로고침 뒤에도 남는다. 비공개 안내가 보인다.
- [ ] (1~3부) 학교 데이터가 없을 때 안내가 보이고 직접 입력은 된다. 오류가 나지 않는다.
- [ ] (1~3부) 375px 폭에서 가로 스크롤 없이 패널을 열고 넣고 닫을 수 있다. 키보드만으로도 된다.
- [ ] 각 부의 테스트가 있고 통과한다.
- [ ] 클라이언트 컴포넌트가 `@/lib/data`(index)·`node:*` 를 import 하지 않는다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (lint는 경고도 실패)
- [ ] 화면을 바꾼 부는 PR에 PC·375px 확인 내용 (스크린샷 또는 확인한 조작을 글로)
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (특히 4-1: 화면·테스트에 실제 과목·규정을 지어 넣지 않음, 4-3: 5년 계획과 메모를 서버로 보내지 않음)

## 하지 말 것
- 학교 규정·과목·학점·비교과 프로그램·포인트·마이크로디그리 이수 조건 지어내기 (입력 칸 예시 문구에도 실제 과목·프로그램 이름을 넣지 않는다)
- `lib/roadmap/schema.ts` 바꾸기, 새 저장 항목 만들기 (넣을 학기·패널 열림 상태·탭 선택은 저장하지 않는다)
- 졸업요건 판정·부족 계산 (T-007), S22 (T-008), 복사·공개·로그인 (T-028·T-029)
- 4부·5부를 선행 작업 전에 시작하기
- 패키지 추가, 범위 밖 리팩터링, 브라우저 `alert`·`confirm`·`prompt`

## 사람이 확인할 점 (리뷰 때)
1. **넣는 방법.** SCREENS S21은 끌어 놓기를 먼저 적었다. 이 지시서는 "넣을 학기 고르기 + [넣기] 버튼"을 기본으로 하고 끌기를 5부로 뒀다. 휴대폰과 키보드에서 같은 방법으로 쓰게 하려는 것이고 드래그 승인을 기다리지 않아도 된다.
2. (kyu0lee) **마이크로디그리 과목을 로드맵에 같이 넣기.** `micro_degrees.csv` 에는 과목 이름만 있고 과목 코드가 없다. 이름으로 `courses.csv` 와 맞추면 틀릴 수 있어 이번에는 묶음을 보여 주기만 한다. 과목 코드 열이 생기면 [과목도 같이 넣기]를 붙일 수 있다.
3. (kyu0lee) **마이크로디그리 이수 조건.** 묶음의 과목을 모두 들어야 하는지 일부만인지 데이터에 없다. 그래서 필요 학점 합계를 보여 주지 않는다. T-007 마이크로디그리 진행률과 같은 문제다.
4. **기타 과목 학점 범위.** DB 열(`numeric(3,1)`)에 맞춰 0~99.9로 막았다. 오타(예: 3 대신 30)를 더 걸러야 하면 상한을 팀이 정한다. 학교 규정 값은 넣지 않았다.
5. **5년 계획 글 저장 시점.** 공통 규칙은 "바꾸면 바로 저장"인데 글은 한 글자마다 저장하지 않고 입력 칸에서 나갈 때 저장한다. 칩은 바로 저장한다. 입력 중에 창을 닫으면 마지막 글이 안 남을 수 있다.
6. **교과가 아닌 항목의 같은 이름.** 비교과·교외활동은 같은 이름을 여러 학기에 넣을 수 있게 두었다 (어학시험을 두 번 보는 경우 등).
7. **비교과 `programId`.** 지금은 비워 둔다. 비교과 목록 데이터가 생기면(12/08 결정) 목록에서 고르는 방식으로 바꾼다.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
