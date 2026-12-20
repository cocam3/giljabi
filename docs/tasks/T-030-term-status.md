# 작업지시서 T-030: 이번 학기 현황 화면 (S30)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 두 부로 나눈다. 1부만으로 화면이 완성되고, 2부는 T-038 1부(#82)가 main 에 들어온 뒤 붙이는 작은 PR 이다.
> 줄이는 규칙 3번(ROADMAP 2단계, 12/24 점검)에 걸리면 이 화면을 통째로 뺀다. 그래서 다른 화면이 이 작업의 파일에 기대지 않게 만든다 (홈 카드 ⑦이 쓸 함수 하나만 예외, 아래 1-4).

| 부 | 브랜치 | 내용 | 선행 |
|---|---|---|---|
| 1부 | `feat/T-030-term-status` | 판단 함수 + `/guard` 화면 (학기 고르기, 종류별 체크리스트, 완료 비율, 완료 체크 저장) | T-006 (merge 됨) |
| 2부 | `feat/T-030-term-goal` | 맨 위 학기 목표 한 줄 (읽기만) | 1부, T-038 1부 |

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환)
- 마감: 2026-12-31 (ROADMAP 2단계 12/22–12/31 칸)

## 목표 (한두 문장)
학기 중인 학생이 대표 로드맵의 이번 학기 칸을 종류별 체크리스트로 보고, 끝낸 것을 바로 체크해 "5개 중 2개 완료" 처럼 얼마나 했는지 확인한다.

## 배경
- `docs/SCREENS.md` S30 (`/guard`, 3순위), 4장 홈 카드 ⑦, 5장 메뉴 옆 상태("5개 중 2개 완료" / "이번 학기 계획 없음"), `docs/LMS_EXAMPLE_GAP.md` 3장 "학기 선택" 행.
- 보여 줄 것은 **전부 로드맵 항목에 들어 있는 사본**(과목명·학점·이름·종류)이다. `data/rules` 를 읽지 않는다. 그래서 학교 데이터가 없어도 이 화면은 그대로 동작한다.
- 완료 체크 규칙은 S21 과 같다: `canToggleCompleted(item, termStatus(term, profile))` (지난·이번 학기만 체크, 앞 학기는 이미 체크된 것을 끄기만).
- 저장은 S21 과 같은 저장소(`useRoadmapRepository()`)에 로드맵 전체를 저장한다. 로그인하면 계정, 아니면 이 기기.
- S30 의 "지금 할 일 카드"는 T-020(규칙 엔진 '지금 할 일', T-007 뒤)이 있어야 만든다. **이 작업에서는 만들지 않는다.** T-020·T-021 때 이 화면 아래에 붙인다.

## 1부: 판단 함수와 화면

**1. 판단 — `lib/roadmap/termStatusView.ts` (새, 순수 함수)**
```ts
import type { Profile, Roadmap, RoadmapItem } from "./schema";
import type { TermKey, TermStatus } from "./terms";

export type ChecklistGroupKey = "course" | "extracurricular" | "academic" | "external";
export interface ChecklistGroup { key: ChecklistGroupKey; label: string; items: RoadmapItem[] }
export interface TermChecklist {
  term: TermKey;
  label: string;            // termLabel(term)
  status: TermStatus;       // termStatus(term, profile)
  groups: ChecklistGroup[]; // 항목이 있는 묶음만, 아래 순서
  total: number;            // 이 학기 항목 수
  done: number;             // 그중 completed
  credits: { planned: number; completed: number }; // 교과(course·otherCourse) 학점 합
}
export function currentTermKey(profile: Profile): TermKey;
export function termChoices(roadmap: Roadmap, profile: Profile): TermKey[];
export function termChecklist(roadmap: Roadmap, term: TermKey, profile: Profile): TermChecklist;
export function termProgressText(done: number, total: number): string;
```
- `currentTermKey`: `${currentYear}-${currentSemester}`.
- `termChoices`: `visibleTermsWithItems(roadmap.showSeasonal, roadmap)` 순서 그대로. 이번 학기는 항상 들어 있다 (정규 학기라 늘 보임).
- `termChecklist`:
  - 묶음 순서와 이름: 교과(`course`·`otherCourse`) → 비교과(`extracurricular`) → 학사제도(`academic`) → 교외활동(`external`). 이름은 `"교과"`, `"비교과"`, `"학사제도"`, `"교외활동"`.
  - 묶음 안 순서는 로드맵 `items` 배열에서의 순서 그대로 (S21 학기 칸과 같은 순서).
  - 항목이 없는 묶음은 넣지 않는다.
  - `credits` 는 교과 항목의 `credits` 합. 학점은 항목 사본 값 그대로 쓰고 다시 계산하거나 반올림하지 않는다 (0.5 학점 그대로).
- `termProgressText`: `total === 0` → `"이번 학기 계획 없음"`, 아니면 `"${total}개 중 ${done}개 완료"`. **홈 카드 ⑦과 메뉴 옆 상태(T-020·T-021)가 이 함수를 쓴다.** S30 을 줄여도 이 함수는 남긴다.
- `lib/roadmap/index.ts` 에서 export 한다.

**2. 페이지 — `app/(guard)/guard/page.tsx` (지금 "준비 중" 자리를 바꿈)**
- `metadata.title`: `"이번 학기 현황 — 길잡이"`.
- `app/me/page.tsx` 와 같은 틀: "← 홈으로" 링크, h1 "이번 학기 현황", 설명 한 줄 "대표 로드맵의 이번 학기 칸을 체크하며 계획대로 하고 있는지 봐요.", 그 아래 클라이언트 컴포넌트.

**3. 화면 — `components/guard/TermStatus.tsx` (새, `"use client"`)**
- 불러오기: `useRoadmapRepository()` 가 준비되면 `getProfile()`·`getPrimaryRoadmapId()` → `getRoadmap(id)`. 불러오는 동안 "불러오는 중…".
- 상태별 글 (위에서부터 먼저 맞는 것 하나):
  1. 기본 정보 없음 → "입학년도와 지금 학기를 알려 주면 이번 학기를 보여 줘요" + [기본 정보 입력] → `/me`
  2. 대표 로드맵 없음 → "아직 로드맵이 없어요" + [로드맵 만들기] → `/plan`
  3. 불러오기 실패 → `role="alert"` 에 오류 글(`RoadmapStorageError` 면 그 message, 아니면 "불러오지 못했어요") + [다시 시도]
- 정상일 때 위에서부터
  1. 로드맵 이름 (트랙 이름은 학교 데이터가 있어야 하므로 넣지 않는다) + [로드맵에서 고치기] → `/plan/{id}`
  2. 학기 고르기: `<select>` (`<label>` "학기"), 선택지 `termChoices`, 글은 `termLabel`, 기본값 `currentTermKey`. 이번 학기 선택지 글 뒤에 " (이번 학기)".
  3. 완료 비율: `termProgressText` 글 + 막대(`role="progressbar"`, `aria-valuenow`=done, `aria-valuemax`=total, 글이 함께 있으므로 색만으로 나타내지 않음). 교과가 있으면 아래 작은 글 "교과 {planned}학점 계획 · {completed}학점 완료".
  4. 묶음마다 h2(묶음 이름 + 개수) + 체크리스트. 한 줄 = 체크박스 + 이름 + 작은 보조 글.
     - 이름: 교과는 `courseName`, 나머지는 `name`.
     - 보조 글: `course`·`otherCourse` = "{credits}학점", `otherCourse` 는 앞에 "기타 과목 · ", `external` = `category`. 그 밖은 없음.
     - 체크박스는 `<label>` 로 이름과 묶고, `canToggleCompleted` 가 false 면 `disabled` + 줄 아래 작은 글 "앞 학기 항목은 그 학기가 되면 체크할 수 있어요" (묶음마다 한 번만).
     - 메모는 보여 주지 않는다 (S21 에서 본다).
  5. 항목이 하나도 없는 학기 → "이 학기 계획이 없어요" + [로드맵에서 고치기].
- 체크 저장: `setCompleted(roadmap, itemId, checked)` → 화면 먼저 바꾸고 `repository.saveRoadmap(next)`. 실패하면 이전 로드맵으로 되돌리고 `role="alert"` "저장하지 못했어요" + 오류 message. 오른쪽 위 `role="status"` 에 `saveStatusLabel(saveState, savePlace)` (`savePlace` 는 `useAccountStatus()` 가 `loggedIn` 이면 `"account"`, 아니면 `"device"`. S21 과 같은 규칙).
  - 저장이 끝나기 전에 다른 칸을 또 체크하면 **마지막 체크까지 반영된 로드맵이 마지막으로 저장**되어야 한다. 화면 상태의 최신 로드맵을 ref 로 들고 다음 변경은 그 위에 적용하고, 저장 요청은 앞 요청이 끝난 뒤 차례로 보낸다 (늦게 끝난 앞 요청이 뒤 상태를 덮지 않게).
- 375px 에서 가로 스크롤 없음, 체크 줄·버튼·링크 높이 44px 이상, `focus-visible` 테두리. 긴 과목명은 줄바꿈.

**4. 들어오는 길**
- 홈 메뉴(T-021)가 아직 없으므로 이 작업에서 다른 화면에 링크를 넣지 않는다. `/guard` 주소로 직접 들어와 확인한다.

### 1부 테스트 — `tests/roadmap/termStatusView.test.ts` (새)
- `currentTermKey`: 2학년 1학기 → `"2-1"`.
- `termChoices`: 계절학기 끔 + 계절 칸 항목 없음 → 정규 8칸만 / 계절 칸에 항목이 있으면 그 칸 포함 / 계절학기 켬 → 16칸.
- `termChecklist`:
  - 다른 학기 항목 제외, 묶음 순서(교과 → 비교과 → 학사제도 → 교외활동), `otherCourse` 가 교과 묶음에 들어감, 빈 묶음 없음, 묶음 안 순서 = `items` 순서.
  - `total`·`done`, `credits` (0.5 학점 포함 합, 비교과 등은 학점에 안 들어감).
  - `status`: 지난·이번·앞 학기.
  - 항목 없는 학기 → `groups: []`, `total: 0`.
- `termProgressText`: 0개 → "이번 학기 계획 없음", 5개 중 2개 → "5개 중 2개 완료".
- 값은 전부 가짜(`FAKE-`), 학교 과목·학점을 지어내지 않는다.

### 1부 건드릴 파일
- `lib/roadmap/termStatusView.ts` (새), `lib/roadmap/index.ts` (export)
- `app/(guard)/guard/page.tsx` (바꿈)
- `components/guard/TermStatus.tsx` (새)
- `tests/roadmap/termStatusView.test.ts` (새)

### 1부 완료 조건
- [ ] 기본 정보 없음·로드맵 없음·불러오기 실패 글이 위와 같다.
- [ ] 이번 학기가 기본으로 열리고, 학기를 바꾸면 그 학기 칸 항목이 묶음별로 보인다.
- [ ] 이번 학기 항목을 체크하면 비율 글·막대·교과 학점이 바로 바뀌고, 새로 고쳐도 남는다. S21 같은 칸에도 체크가 보인다.
- [ ] 앞 학기 항목은 체크할 수 없고 안내 글이 한 번 보인다. 이미 체크된 앞 학기 항목은 끌 수 있다.
- [ ] 저장 실패(개발 서버에서 저장 요청을 막아 봄) 때 체크가 되돌아가고 알림이 보인다.
- [ ] 빠르게 세 칸을 연달아 체크해도 새로 고친 뒤 세 칸 모두 체크되어 있다.
- [ ] `tests/roadmap/termStatusView.test.ts` 가 위 테스트를 담고 통과한다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (build 는 사람이 돌림)
- [ ] 화면 사진을 PR에 붙인다 (PC·375px, 이번 학기·앞 학기·빈 학기·기본 정보 없음). 사진은 사람이 찍는다.
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 2부: 맨 위 학기 목표 한 줄 (T-038 1부 merge 뒤)
- T-038 1부가 로드맵에 학기별 목표 `termGoals`(학기 → 글, 빈 학기는 키 없음)를 더한다. 2부는 S30 맨 위(로드맵 이름 아래, 학기 고르기 위)에 **고른 학기의 목표**를 한 줄로 보여 준다: "학기 목표 · {글}". 목표가 비어 있으면 그 줄을 그리지 않는다.
- 여기서는 **읽기만** 한다. 고치기는 S21 학기 칸 머리에서 한다 ([로드맵에서 고치기]).
- 테스트: `termChecklist` 결과나 별도 함수로 고른 학기의 목표를 돌려주는 것 1~2개 (빈 글 → 없음).
- 건드릴 파일: `lib/roadmap/termStatusView.ts`, `components/guard/TermStatus.tsx`, 그 테스트. T-038 이 정한 형식·함수 이름을 그대로 쓰고 새로 만들지 않는다.

## 건드리면 안 되는 파일 (1·2부 공통)
- `data/rules/**`, `lib/rules/**`, `lib/data/**`, `lib/db/**`, `lib/ai/**`, `app/api/**`, `supabase/**`
- `components/roadmap/**` (S21 은 고치지 않는다. 필요한 함수는 `lib/roadmap` 에서 import)
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json` (필요하면 멈추고 질문)
- `app/zz-preview/**`

## 필요한 데이터
- 없음. 로드맵 항목의 사본만 쓴다. `data/rules/` 에 아무것도 넣지 않는다.

## 하지 말 것
- 지금 할 일 카드 (T-020·T-021), 홈 메뉴 링크 (T-021)
- 학기 목표 고치기 칸 (S21 몫)
- 트랙 이름·이수구분처럼 학교 데이터가 있어야 하는 글
- 남의 담당 폴더 고치기, 패키지 추가, 범위 밖 리팩터링

## 사람이 확인할 점 (리뷰 때)
1. (kyu0lee) `termProgressText` 를 홈 카드 ⑦·메뉴 상태가 그대로 쓰는 것, "이번 학기"의 기준을 기본 정보의 지금 학기로 둔 것.
2. (2junewoo) 체크 줄 보조 글(학점·기타 과목·교외활동 종류)이 S21 과 어긋나지 않는지.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
