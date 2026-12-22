# 작업지시서 T-006: 로드맵 편집 ① (S20 간단판 + S21 학기 칸 + 드래그)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 크기가 커서 **세 PR**로 나눈다. 1부(S20 목록·새 로드맵) → 2부(S21 편집 화면, 드래그 없이) → 3부(드래그 앤 드롭). 뒤 부는 앞 부 브랜치 위에서 이어 간다.
> 1·2부는 새 패키지가 없어 바로 할 수 있다. 3부는 드래그 라이브러리 승인 뒤에 한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환). **1부는 임솔 추가** (S20은 2단계 T-028부터 임솔 화면), **3부는 임솔 추가** (패키지 승인)
- 브랜치: 1부 `feat/T-006-plan-list`, 2부 `feat/T-006-editor`, 3부 `feat/T-006-drag`
- 선행 작업: T-004 (merge 됨), T-005 (`summarizeCredits`, PR #29)
- 마감: 12/14 수립 마감 안. 1부 12/08, 2부 12/10, 3부 12/11 제안 (T-027·T-008이 뒤에 남음)

## 목표 (한두 문장)
학생이 로그인 없이 새 로드맵을 만들고, 1~4학년 학기 칸에 놓인 항목을 보고, 완료 체크·옮기기·빼기를 하고, 학기마다 학점 합계를 본다. 3부가 끝나면 항목을 끌어서 옮길 수 있다.
항목을 새로 넣는 패널(교과·비교과·학사제도·교외활동 탭)은 T-027이다. T-006에서 항목이 생기는 길은 **권장 과목 미리 채우기** 하나다.

## 배경
- `docs/SCREENS.md` 1장(375px 휴대폰에서도 모든 기능), 2장 확정 10·15·16, 6장 S20·S21, 7장 저장.
- `docs/DECISIONS.md` 2026-11-27: S21에 드래그와 함께 **버튼으로 옮기기**(카드 메뉴 [옮기기] → 학기 고르기)를 둔다. S20은 1단계에 2junewoo가 처음 만들고 T-028부터 임솔이 맡는다.
- 데이터 형식·저장소는 T-004(`lib/roadmap`), 학점 합계는 T-005(`lib/rules` 의 `summarizeCredits`)를 그대로 쓴다. `lib/roadmap/schema.ts` 는 바꾸지 않는다 (T-026 DB 테이블이 이 형식에 맞춰져 있다).
- 달성률 막대 3개의 판정은 T-007(kyu0lee, 12/07)이다. T-006은 **자리와 T-005로 알 수 있는 숫자만** 보여 준다. T-007 타입을 대신 만들지 않는다.
- **이 Next.js는 16 버전이고 `next.config.ts` 에 `cacheComponents` 가 켜져 있다.** 코드를 쓰기 전에 아래를 읽는다.
  - `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`
  - `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md`
  - `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md` (`'use cache'`, `<Suspense>`, blocking-route)
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md` (`params` 는 `Promise`)

## 1·2·3부 공통 규칙
- **학교 데이터 읽기**: 서버에서 `loadRules()`(`@/lib/data`)로 읽어 필요한 배열만 클라이언트 컴포넌트에 넘긴다. 클라이언트 코드는 `@/lib/data` 를 import 하지 않는다(타입은 `@/lib/data/schemas`).
  - 지금 `data/rules/` 에 CSV가 없다. `loadRules()` 는 `RulesValidationError` 를 던진다. **잡아서 "아직 학교 데이터가 없어요"를 보여 주고 페이지는 정상으로 그린다.** 빌드 중 예외가 나면 CI가 깨진다.
  - 읽는 함수는 `'use cache'` 로 감싼다 (데이터는 배포 때만 바뀜). 결과 모양: `{ ok: true; data: RuleData } | { ok: false }`
- **저장소**: `createLocalRepository()` 를 컴포넌트마다 따로 만들지 말고 `components/roadmap/useRoadmapRepository.ts` 한 곳에서 만든다. T-028이 로그인했을 때 서버 저장소로 바꾸는 자리다. 서버 렌더링 중에는 만들지 않는다(브라우저에서만).
- **불러오기 보고** (`getLoadReport()`, T-004): `recovered` 면 "저장된 로드맵 일부를 읽지 못했어요", `storageUnavailable` 이면 "이 브라우저에서는 저장되지 않아요"를 화면 위에 작게 띄운다.
- **저장**: 바꾸면 바로 `saveRoadmap`. 화면 오른쪽 위에 "저장 중… / 이 기기에 저장됨 / 저장하지 못했어요" 를 작게 표시한다. `RoadmapStorageError` 의 `message` 를 그대로 띄우고, 저장에 실패하면 화면 상태를 저장 전으로 되돌린다.
- **판단 로직은 순수 함수**로 `lib/roadmap/view.ts`·`lib/roadmap/prefill.ts` 에 두고 테스트한다. vitest는 node 환경에서 `tests/**/*.test.ts` 만 돌린다. 컴포넌트 테스트 도구는 없고 추가하지 않는다. 화면은 아래 '수동 확인'과 스크린샷으로 확인한다.
- **문구**: 쉬운 말. 이수구분은 처음 나올 때 풀어 쓴다 (전기 = 전공기초, 전필 = 전공필수, 전선 = 전공선택). 카드에는 짧게 쓰고 `title` 속성으로 풀이를 단다.
- **휴대폰**: 375px 폭에서 가로 스크롤 없이 모든 조작이 된다. Tailwind만 쓴다.
- 접근성: 버튼·체크박스에 이름(`aria-label` 또는 보이는 글)을 붙인다. 키보드로 모든 버튼에 갈 수 있다.

---

## 1부: S20 내 로드맵 목록 + 새 로드맵 (`feat/T-006-plan-list`)

### 해야 할 일
1. **학교 데이터 읽기** — `app/(plan)/loadPlanRules.ts`
   - 위 공통 규칙대로. 서버 전용(파일 위 `import "server-only"` 는 패키지가 없으면 쓰지 않는다. 주석으로 서버 전용이라 적는다).
2. **S20 페이지** — `app/(plan)/plan/page.tsx` (지금 "짜다 — 준비 중" 자리)
   - 서버에서 트랙 목록을 읽어 `RoadmapList` 에 넘긴다. 데이터가 없으면 빈 배열과 `rulesMissing` 표시를 넘긴다.
3. **목록** — `components/roadmap/RoadmapList.tsx` (클라이언트)
   - 카드마다: 이름, 1트랙·2트랙 이름(`tracks` 에서 `track_id` 로 찾음. 없으면 ID 그대로 + "트랙 데이터 없음"), 2트랙이 `null` 이면 "2트랙 아직 미정", 희망 진로, **대표** 표시
   - 버튼: [열기] → `/plan/[roadmapId]`, [대표로 정하기](대표가 아닐 때), [지우기](누르면 카드 안에 "정말 지울까요? [지우기] [취소]". 브라우저 `confirm` 은 쓰지 않는다)
   - [복사하기]·[공개하기]·진행률은 T-028·T-007 뒤라 이번에 넣지 않는다.
   - 비었을 때: "아직 로드맵이 없어요" + [새 로드맵]
4. **새 로드맵 만들기** — `components/roadmap/NewRoadmapForm.tsx` (클라이언트)
   - 입력: 이름(필수, 40자 이하), 1트랙(필수, `status = 운영` 인 트랙만, 이름 옆에 주간·야간), 2트랙(선택, "아직 미정" 기본, 1트랙과 같은 트랙은 고를 수 없음), 희망 진로(직무 이름 한 줄, 100자 이하, 빈 값 허용)
   - 학번·이름 같은 개인 정보 입력란을 만들지 않는다.
   - 확인 → `createRoadmap` → `saveRoadmap` → `/plan/[roadmapId]` 로 이동
   - 트랙 데이터가 없으면 폼 대신 "트랙 데이터가 아직 없어요. 데이터가 들어오면 새 로드맵을 만들 수 있어요."
   - 입력 검사는 `lib/roadmap/view.ts` 의 `validateNewRoadmapInput(input, tracks)` → `{ ok: true } | { ok: false; errors: Partial<Record<"name" | "track1Id" | "track2Id" | "career", string>> }` 로 한다. 문구는 화면에 그대로 띄울 한국어.
5. **편집 화면 자리** — `app/(plan)/plan/[roadmapId]/page.tsx`
   - 1부에서는 이름만 보여 주는 자리로 둔다 (이동이 되는지 확인용). 2부에서 채운다. `params` 는 `Promise` 다.

### 테스트 (1부) — `tests/roadmap/view.test.ts`
- `validateNewRoadmapInput`: 정상 / 이름 빈 값 / 이름 41자 / 1트랙 없음 / 1트랙이 `tracks` 에 없음 / 1트랙이 모집중지 / 2트랙 = 1트랙 / 2트랙 `null` 허용 / 희망 진로 101자
- 트랙은 `FAKE-PL-T1` 처럼 가짜 값

### 건드릴 파일 (1부)
- `app/(plan)/loadPlanRules.ts`(새), `app/(plan)/plan/page.tsx`, `app/(plan)/plan/[roadmapId]/page.tsx`(새)
- `components/roadmap/RoadmapList.tsx`·`NewRoadmapForm.tsx`·`useRoadmapRepository.ts`(새)
- `lib/roadmap/view.ts`(새), `lib/roadmap/index.ts`(export 추가), `tests/roadmap/view.test.ts`(새)

---

## 2부: S21 로드맵 편집 화면, 드래그 없이 (`feat/T-006-editor`, 1부 브랜치 위)

### 해야 할 일
1. **서버 페이지** — `app/(plan)/plan/[roadmapId]/page.tsx`
   - 학교 데이터(`courses`, `tracks`)를 읽어 `RoadmapEditor` 에 `roadmapId` 와 함께 넘긴다.
2. **편집기** — `components/roadmap/RoadmapEditor.tsx` (클라이언트)
   - 저장소에서 기본 정보와 로드맵을 읽는다. 로드맵이 없으면 "로드맵을 찾을 수 없어요" + [내 로드맵 목록으로].
   - 맨 위: 로드맵 이름, 1·2트랙, 희망 진로, [계절학기 칸 보이기] 스위치(`updateRoadmapInfo({ showSeasonal })`), 저장 상태
   - 그 아래 `ProgressBars`, 그 아래 `TermGrid`
   - 학점은 `summarizeCredits(roadmap, courses)` 결과 하나를 계산해 아래 컴포넌트에 나눠 준다.
3. **달성률 자리** — `components/roadmap/ProgressBars.tsx`
   - 졸업학점: "완료 ○학점 · 계획 포함 ○학점" (T-005 `total`). 필요 학점 자리는 "필요 학점은 졸업요건 계산이 준비되면 보여요"
   - 비교과 포인트: "비교과 포인트 규정 데이터 준비 중"
   - 로드맵 진행률: "준비 중"
   - T-007이 끝나면 이 컴포넌트에 값을 넣는다. 지금은 props로 `total` 만 받는다.
4. **학기 칸** — `components/roadmap/TermGrid.tsx`, `TermCell.tsx`
   - 보일 칸은 `lib/roadmap/view.ts` 의 `visibleTerms(showSeasonal)` 로 정한다.
     - 계절 꺼짐: 정규 8칸. 1024px(`lg`) 이상은 4칸씩 2줄(1-1 1-2 2-1 2-2 / 3-1 3-2 4-1 4-2)
     - 계절 켜짐: 16칸 `TERM_ORDER` 순서. 1024px 이상은 4칸씩 4줄 = 한 줄이 한 학년(1-1 1-S 1-2 1-W)
     - 768~1023px(`md`)는 한 줄 2칸, 그보다 좁은 휴대폰은 세로 목록 한 줄
     - 항목 추가 패널(T-027)이 열려 있는 동안은 1024px 이상에서도 한 줄 2칸 (2026-12-03 2junewoo 확인, `docs/DECISIONS.md`)
   - 계절 칸이 꺼져 있어도 그 칸에 항목이 있으면 그 칸만 보여 주고 "계절학기 항목" 표시를 단다 (항목이 숨지 않게).
   - 칸 제목: `termLabel(term)` → "1학년 1학기", "1학년 여름학기", "1학년 겨울학기"
   - 칸 상태: `termStatus(term, profile)` → "지난 학기 / 이번 학기 / 앞으로". 기본 정보가 없으면 표시하지 않는다.
   - 칸 학점: "○학점 (완료 ○)" — T-005 `byTerm[term]`
   - 칸 안 항목 순서 = `itemsInTerm(roadmap, term)` 순서
   - 빈 칸: "여기로 끌어 놓으세요" (3부 전까지는 "아직 항목이 없어요")
5. **항목 카드** — `components/roadmap/ItemCard.tsx`
   - 보이는 것: 종류(교과·기타 과목·비교과·학사제도·교외활동), 이름, 학점(교과·기타 과목만, T-005 `items` 의 `credits`), 교과는 이수구분(1트랙 것, 없으면 2트랙 것)
   - 표시: T-005 `needsCheck` 에 있으면 "확인 필요"(title: "지금 고른 트랙 교육과정에 없는 과목이에요"), `sharedCourses` 에 있으면 "두 트랙 공통"(title: "두 트랙 사이 중복 인정 규정 데이터가 아직 없어 두 트랙에 모두 셌어요"), `duplicateOf` 가 있으면 "같은 과목이 이미 있어요"
   - **완료 체크박스**: 켤 수 있는지는 `canToggleCompleted(item, status)` 로 정한다.
     - 지난·이번 학기 칸: 켜고 끌 수 있다.
     - 앞으로 칸: 켤 수 없다. 이미 완료인 항목(기본 정보를 바꾼 경우 등)은 끄는 것만 된다.
     - 기본 정보가 없으면(`status === null`) 켤 수 없다. 화면 위에 한 번 "입학년도와 지금 학기를 입력하면 지난 학기 완료 체크를 할 수 있어요" + [기본 정보 입력](`/me`, T-022가 만든다)
   - **카드 메뉴** (버튼 하나 → 펼침 목록, 키보드로 열고 닫기)
     - [옮기기] → 학기 고르기 목록(지금 보이는 칸 + 계절 칸은 꺼져 있으면 빼기) → `moveItem(roadmap, id, term, 끝)`. 휴대폰에서 드래그 대신 쓰는 길이다.
     - [빼기] → `removeItem`. 되돌리기는 화면 아래 알림 "○○을 뺐어요 [되돌리기]" (5초, 이전 로드맵으로 복구)
     - [메모] → 교외활동·기타 과목 카드만. 200자 이하 입력 → `updateItemMemo`
6. **권장 과목 미리 채우기** — `components/roadmap/PrefillPrompt.tsx`, `lib/roadmap/prefill.ts`
   - 로드맵 항목이 0개일 때 학기 칸 위에 카드로 "내 1트랙 권장 과목을 학기 칸에 미리 채울까요?" [채우기] [빈 칸으로 시작]
   - [빈 칸으로 시작]은 이 화면에서만 카드를 닫는다. 기억할 필드가 스키마에 없으므로 다시 열면 항목이 0개인 동안 다시 보인다. 스키마를 바꾸지 않는다.
   - `recommendedCourseItems(courses, trackId, makeId)` → `RoadmapItemInput[]`
     - 그 트랙 `courses` 행을 `term = \`${year}-${semester}\`` 칸에 `kind: "course"`, `courseCode`, `courseName`, `credits`, `trackId` 로 바꾼다.
     - 같은 과목 코드 행이 여럿이면 처음 행 하나만 (T-005와 같은 규칙)
     - 순서: `TERM_ORDER` 순, 같은 학기는 `courses` 배열 순서
     - `makeId` 는 인자로 받아 테스트에서 고정한다 (화면에서는 `crypto.randomUUID`)
   - [채우기] → 받은 항목을 `addItem` 으로 차례로 넣고 한 번에 저장한다. 1트랙 교육과정 데이터가 없으면 카드 대신 "1트랙 교육과정 데이터가 아직 없어요"

### 테스트 (2부)
- `tests/roadmap/view.test.ts` 에 더하기
  - `visibleTerms(false)` 8칸 순서, `visibleTerms(true)` 16칸 = `TERM_ORDER`
  - 계절 꺼짐 + `1-S` 에 항목 → 보일 칸에 `1-S` 포함 (함수 이름·모양은 Codex가 정하되 이 경우를 테스트)
  - `termLabel`: `1-1`, `2-S`, `4-W`
  - `canToggleCompleted`: past·current 켜기·끄기 가능 / future 미완료 불가·완료는 끄기만 / `null` 불가
- `tests/roadmap/prefill.test.ts`
  - 트랙 두 개가 섞인 가짜 `courses` 에서 한 트랙 것만, 학기 칸 변환, 같은 코드 중복 행은 하나, 순서, 다른 트랙만 있으면 빈 배열
  - 결과를 `addItem` 으로 모두 넣으면 실패(`duplicate`)가 하나도 없다

### 수동 확인 (2부, PR에 스크린샷)
학교 데이터가 있어야 확인할 수 있다. 아래 '사람이 확인할 점' 1을 본다.
- PC 폭: 새 로드맵 → 미리 채우기 → 8칸에 과목이 놓이고 칸마다 학점 합계
- 375px 폭: 세로 목록, 가로 스크롤 없음, 카드 메뉴 [옮기기]로 다른 학기로 옮기기
- 기본 정보 없음: 체크박스가 꺼져 있고 안내가 보임
- 계절 칸 켜기·끄기
- 새로고침 뒤에도 그대로 (이 기기 저장)

### 건드릴 파일 (2부)
- `app/(plan)/plan/[roadmapId]/page.tsx`
- `components/roadmap/RoadmapEditor.tsx`·`ProgressBars.tsx`·`TermGrid.tsx`·`TermCell.tsx`·`ItemCard.tsx`·`PrefillPrompt.tsx`(새)
- `lib/roadmap/view.ts`, `lib/roadmap/prefill.ts`(새), `lib/roadmap/index.ts`
- `tests/roadmap/view.test.ts`, `tests/roadmap/prefill.test.ts`(새)

파일이 지시서 기준(5개 안팎)보다 많다. 컴포넌트가 작고 한 화면이라 한 PR로 한다. Codex가 한 번에 끝내기 어려우면 4~6번(칸·카드·미리 채우기)을 먼저 끝내고 보고한다.

---

## 3부: 드래그 앤 드롭 (`feat/T-006-drag`, 2부 브랜치 위)

### 패키지 (승인 필요, 승인 전에는 3부를 시작하지 않는다)
- `@dnd-kit/core` **6.3.1** (2024-12-05 배포), `@dnd-kit/sortable` **10.0.0** (2024-12-04), `@dnd-kit/utilities` **3.2.2** (2023-11-06)
  - 정확한 버전 고정, 모두 배포 2주 이상 지남 (T-026과 같은 기준). peer 의존성 `react >=16.8` 로 React 19에 맞음.
  - 고른 이유: 키보드 센서·터치 센서와 스크린 리더 안내가 들어 있다 (SCREENS S21 "키보드·터치로도 옮길 수 있는 것"). 칸 사이 이동과 칸 안 순서 바꾸기를 같은 방식으로 할 수 있다.
  - 고르지 않은 것: `@dnd-kit/react` 는 아직 0.x 버전이다.
- 승인 뒤 **사람(또는 Claude)이 `npm install` 로 먼저 넣어 둔다.** Codex 작업 환경은 네트워크가 막혀 있을 수 있다. Codex는 다른 패키지를 추가하지 않는다.

### 해야 할 일
1. `RoadmapEditor` 에 드래그 영역을 두고, 학기 칸을 놓을 곳으로, 항목 카드를 끌 수 있게 만든다.
   - 칸 → 다른 칸, 칸 안 순서 바꾸기 둘 다 `moveItem(roadmap, itemId, toTerm, toIndex)` 하나로 처리한다. `toIndex` = 놓은 뒤 그 칸 안 위치.
   - 놓으면 바로 저장 (공통 규칙).
2. 센서: 마우스(조금 움직여야 시작), 터치(꾹 눌러야 시작, 화면 스크롤과 안 겹치게), 키보드(스페이스로 잡고 화살표로 옮기고 스페이스로 놓기)
3. 스크린 리더 안내 문구를 한국어로: "○○을 잡았어요", "○학년 ○학기로 옮겼어요" 등
4. 끄는 중에는 놓을 칸을 테두리로 표시한다. 끌고 있는 카드는 반투명.
5. 빈 칸 문구를 "여기로 끌어 놓으세요" 로 바꾼다.
6. **패널 → 칸 끌기는 T-027이다.** T-027이 같은 드래그 영역에 패널을 붙일 수 있게 드래그 영역을 `RoadmapEditor` 안 한 곳에 두고, 끌기 끝 처리 함수가 "항목 옮기기"와 "새 항목 넣기"를 나눌 자리를 남긴다 (지금은 옮기기만).
7. 카드 메뉴 [옮기기]는 그대로 둔다 (휴대폰용).

### 테스트 (3부)
- 놓은 위치 → `moveItem` 인자로 바꾸는 계산을 순수 함수로 빼고(`lib/roadmap/view.ts`) 테스트한다: 같은 칸 위로·아래로, 다른 칸 중간, 빈 칸, 자기 자리에 놓기(변화 없음)

### 수동 확인 (3부, PR에 스크린샷 또는 짧은 GIF)
- PC 마우스로 칸 사이·칸 안 옮기기
- 키보드만으로 옮기기
- 휴대폰 폭(개발자 도구 터치 모드)에서 꾹 눌러 옮기기, 그냥 밀면 화면이 스크롤됨
- `npm run build` 와 개발 서버에서 hydration 경고가 없다

### 건드릴 파일 (3부)
- `package.json`, `package-lock.json` (위 세 패키지만, 사람이 넣음)
- `components/roadmap/RoadmapEditor.tsx`·`TermCell.tsx`·`ItemCard.tsx`
- `lib/roadmap/view.ts`, `tests/roadmap/view.test.ts`

---

## 건드리면 안 되는 파일 (1·2·3부 공통)
- `data/rules/**` (기획 담당 관리)
- `lib/data/**` (T-002 영역. import만)
- `lib/roadmap/schema.ts`·`repository.ts`·`localRepository.ts`·`ops.ts`·`terms.ts` (T-004. import만. 고쳐야 하면 멈추고 알린다)
- `lib/rules/**` (T-005·T-007. import만)
- `app/(find)/**`, `app/(guard)/**`, `app/page.tsx`, `app/layout.tsx`, `app/api/**`, `app/globals.css`
- `package.json`, `package-lock.json` — 3부의 세 패키지 말고는 없음
- `next.config.*`, `tsconfig.json`, `vitest.config.mts`, `eslint.config.*`
- `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`, `supabase/**`, `tests/fixtures/**`

## 필요한 데이터
- `tracks.csv` (트랙 이름·운영 여부·주야간), `courses.csv` (교육과정, 권장 학년·학기). 지금 `data/rules/` 에 없다.
  - 없어도 화면은 "아직 학교 데이터가 없어요"로 정상 동작해야 한다 (CI·빌드 기준).
  - 실제 화면 확인은 첫 트랙 데이터(kyu0lee) merge 뒤.
- 학기 최대 신청 학점 칸 경고(SCREENS S21)는 데이터가 없어 이번에 넣지 않는다 (T-007 학기 상한 검사와 같이).

## 완료 조건
- [ ] (1부) 학교 데이터가 있으면 새 로드맵을 만들고 목록에서 대표 정하기·지우기가 된다. 없으면 안내가 보이고 오류가 나지 않는다.
- [ ] (2부) 미리 채우기로 과목이 학기 칸에 놓이고 칸마다 학점 합계가 보인다. 완료 체크·[옮기기]·[빼기]·[되돌리기]가 되고 새로고침 뒤에도 남는다.
- [ ] (2부) 375px 폭에서 가로 스크롤 없이 위 조작이 모두 된다.
- [ ] (3부) 마우스·키보드·터치로 칸 사이·칸 안 옮기기가 된다.
- [ ] 각 부의 테스트가 있고 통과한다.
- [ ] 클라이언트 컴포넌트가 `@/lib/data`(index)·`node:*` 를 import 하지 않는다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (lint는 경고도 실패, build에 blocking-route 오류 없음)
- [ ] 화면을 바꾼 부는 PR에 스크린샷 (PC + 375px)
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 학교 규정·과목·학점·트랙 지어내기 (테스트도 가짜 값만, 화면에 예시 과목 넣지 않기)
- 항목 추가 패널·기타 과목 추가·5년 계획 탭 (T-027), 졸업요건 판정·달성률 계산 (T-007), S22 (T-008), 기본 정보 화면 (T-022)
- 복사·공개·로그인·서버 저장 (T-028·T-029)
- `lib/roadmap/schema.ts` 바꾸기, 3부 말고 패키지 추가, 범위 밖 리팩터링
- 브라우저 `alert`·`confirm`·`prompt`

## 사람이 확인할 점 (리뷰 때)
1. **화면 확인용 학교 데이터.** 첫 트랙 데이터가 아직 `data/rules/` 에 없다. 그 전에 화면을 볼 방법(예: 가짜 CSV로 개발 서버만 띄우기)은 팀이 정한다. Codex는 데이터 경로·환경변수를 새로 만들지 않는다.
2. (임솔) **드래그 라이브러리 3개 승인** (3부).
3. (임솔) S20 카드·버튼 구성이 T-028(복사·공개·서버 저장)을 붙이기 좋은지.
4. **[빈 칸으로 시작]을 기억하지 않는 것.** 항목이 0개면 다시 열 때 또 묻는다. 기억해야 하면 스키마 변경이 필요하다(T-028 DB와 같이).
5. 배포판(Vercel)에서 `data/rules` 를 서버가 읽을 수 있는지 (`'use cache'` 와 파일 읽기).

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
