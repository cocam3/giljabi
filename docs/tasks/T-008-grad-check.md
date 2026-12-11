# 작업지시서 T-008: 졸업요건·달성률 화면 (S22)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> **세 PR**로 나눈다. 1부(화면 틀 + 이수구분별 표 + 요건 카드 + 비학점 체크) → 2부(부족 요건마다 다음 행동 + 마이크로디그리) → 3부(T-007 판정 결과 연결).
> **1·2부는 T-007을 기다리지 않는다** (`docs/DECISIONS.md` 2026-12-12). 판정 결과는 이 지시서 2번의 **S22 입력 타입(임시)** 으로 받고, T-007이 아직 없으므로 페이지는 '판정 준비 중'을 넘긴다. 판정이 있을 때의 화면은 테스트·미리 보기의 가짜 값으로 만든다.
> 3부는 T-007(kyu0lee)이 main에 들어온 뒤에 한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환이자 T-007 담당. 2번 입력 타입이 T-007 결과와 맞는지 봐 주기)
- 브랜치: 1부 `feat/T-008-check-view`, 2부 `feat/T-008-fill-actions`, 3부 `feat/T-008-judgement`. 뒤 부는 앞 부 브랜치 위에서 이어 간다.
- 선행 작업: T-005 (merge 됨), T-006 2부 (merge 됨). 3부만 T-007.
- 마감: 1부 12/13 (12/14 수립 마감, 12/16 사용성 테스트 범위), 2부 12/15, 3부 T-007 merge 뒤 바로.

## 목표 (한두 문장)
학생이 로드맵의 [졸업요건 자세히 보기]를 눌러 트랙별·이수구분별 학점과 내 입학년도의 졸업요건을 한 화면에서 본다. 비학점 요건은 직접 [달성했어요]로 체크한다.
판정(충족·부족·졸업 위험)은 T-007이 하고 이 화면은 받은 값을 보여 주기만 한다.

## 배경
- `docs/SCREENS.md` 6장 S22, 4장 '지금 할 일' ④(졸업 위험은 학기 최대 학점 데이터가 있어야 함), 7장(비학점 체크 저장), 9장 4·6(두 트랙 중복 인정·교양 목록 데이터 없음).
- `docs/DECISIONS.md`
  - 2026-11-22: `requirements.value` 는 총학점·전공·교양·비교과면 숫자, 비학점이면 문장이고 학생이 직접 체크한다.
  - 2026-11-27: 판정 엔진 T-007은 kyu0lee. **T-007 결과 타입은 T-007 첫 PR에서 정한다.**
  - 2026-12-02: T-005 결과에는 교양 학점·전공 합계가 없다. 어느 이수구분이 전공 요건에 들어가는지는 T-007이 정한다.
  - 2026-12-12: 이 지시서의 1·2부를 T-007 없이 시작한 이유.
- **이 화면이 계산하는 것은 T-005 `summarizeCredits` 를 부르는 것과 요건 행을 고르는 것뿐이다.** 필요 학점과 합계를 비교해 충족·부족을 정하지 않는다. 그건 T-007의 일이다 (`docs/tasks/T-027-item-panel.md` 4부와 같은 원칙).
- 비학점 체크는 학생 한 명에 하나이고 키는 `requirements.csv` 의 `rule_id` 다 (T-004 지시서 '비학점 요건 체크'). 저장은 `useRoadmapRepository()` 가 주는 저장소의 `getNonCreditChecks()`·`setNonCreditCheck(ruleId, done)` 로 한다. 로그인 여부에 따라 이 기기·계정이 알아서 갈린다.
- T-006 '1·2·3부 공통 규칙'을 그대로 따른다 (학교 데이터는 서버에서 읽어 넘기기, 저장소는 `useRoadmapRepository` 한 곳, 판단 로직은 순수 함수 + vitest, 쉬운 문구, 375px, 접근성, Next.js 16 문서 먼저 읽기).

## 1~3부 공통 규칙
- 주소: `/plan/[roadmapId]/check` (`app/(plan)/plan/[roadmapId]/check/page.tsx`). 서버 페이지가 `loadPlanRules()` 로 학교 데이터를 읽어 클라이언트 컴포넌트에 넘긴다. S21 `app/(plan)/plan/[roadmapId]/page.tsx` 와 같은 모양(`Suspense` + 안쪽 async 컴포넌트)으로 한다.
- 맨 위 왼쪽에 [로드맵 편집으로] 링크(`/plan/[roadmapId]`). 그 아래 로드맵 이름과 "졸업요건·달성률" 제목.
- **화면 판단은 `lib/roadmap/checkView.ts` 순수 함수**로 두고 `tests/roadmap/checkView.test.ts` 로 테스트한다. 컴포넌트에는 계산을 넣지 않는다.
- **판정 상태 글은 화면에서 정하지 않는다.** 2번 타입의 `status` 값을 글로 바꾸기만 한다.
- 데이터에 없는 값은 0으로 그리지 않는다. 0은 '안 들었다'로 읽힌다. "아직 데이터가 없어요"로 쓴다.
- 다른 입학년도·다른 트랙의 요건으로 대신하지 않는다.
- `app/zz-preview` 는 건드리지 않는다 (사람이 화면 확인에 잠깐 쓰는 폴더, 커밋 안 함).

## 2. S22 입력 타입 (임시) — `lib/roadmap/checkView.ts` 에서 export

T-007 결과 타입이 아니라 **이 화면이 받는 모양**이다. 3부에서 T-007 결과를 이 모양으로 바꿔 넘긴다. T-007 결과가 이것과 많이 다르면 3부에서 이 타입을 고친다 (T-007 쪽을 이것에 맞추라고 하지 않는다).
아래를 **이름·모양 그대로** 만든다. 주석도 그대로 옮긴다. 2부에서 필드를 더한다(2부 참고).

```ts
import type { CreditPair } from "@/lib/rules";

/** 요건 하나의 판정 상태. 판정은 T-007 이 한다. */
export type RequirementStatus = "met" | "short" | "risk";

/** 학점·포인트 요건 하나의 판정 (총학점·전공·교양·비교과). 비학점 요건은 판정하지 않는다. */
export interface RequirementJudgement {
  /** requirements.csv rule_id */
  ruleId: string;
  /** 완료 / 계획 포함. 셀 데이터가 없으면 null (교양 목록·비교과 포인트 데이터 없음 등) */
  earned: CreditPair | null;
  /** null = 판정할 데이터가 없음. 화면은 '아직 판정할 데이터가 없어요' */
  status: RequirementStatus | null;
}

/**
 * S22 가 받는 판정 결과.
 * - ready: false → T-007 이 아직 없음. 요건 카드에 '판정 준비 중'
 * - riskComputed: false → 학기 최대 학점 데이터가 없어 졸업 위험을 계산하지 않았음
 */
export type CheckJudgement =
  | { ready: false }
  | { ready: true; requirements: RequirementJudgement[]; riskComputed: boolean };

export const JUDGEMENT_NOT_READY: CheckJudgement = { ready: false };
```

- 1·2부의 페이지는 늘 `JUDGEMENT_NOT_READY` 를 넘긴다.
- `requirements` 에 없는 `rule_id` 의 카드는 '판정 준비 중'과 같은 모양으로 그린다 (판정 결과가 일부 요건만 줄 수 있어서).

---

## 1부: 화면 틀 + 이수구분별 표 + 요건 카드 + 비학점 체크 (`feat/T-008-check-view`)

### 해야 할 일

**1-1. 서버 페이지** `app/(plan)/plan/[roadmapId]/check/page.tsx`
- `loadPlanRules()` 결과에서 `courses`·`tracks`·`requirements` 를 넘긴다. 실패하면 빈 배열 + `rulesMissing: true`.
- 클라이언트 컴포넌트 `components/roadmap/CheckScreen.tsx` 를 그린다. props = `roadmapId`, `courses`, `tracks`, `requirements`, `rulesMissing`, `judgement`(= `JUDGEMENT_NOT_READY`).

**1-2. 불러오기** (`CheckScreen`)
- S21 `RoadmapEditor` 의 `refresh` 와 같은 방법으로 저장소에서 `getRoadmap(roadmapId)`·`getProfile()`·`getNonCreditChecks()` 를 읽는다.
- 상태와 글
  - 읽는 중: "불러오는 중…"
  - 로드맵 없음: S21과 같은 글·링크 ("로드맵을 찾을 수 없어요", [내 로드맵 목록으로])
  - 학교 데이터 없음(`rulesMissing`): 맨 위 막대 아래에 "아직 학교 데이터가 없어요. 데이터가 들어오면 졸업요건과 이수구분별 학점을 보여 줘요." 표와 요건 카드는 그리지 않는다.
  - 읽기 실패: "정보를 불러오지 못했어요. 새로 고쳐 주세요."

**1-3. 맨 위 달성률 막대** — S21 `ProgressBars` 를 그대로 쓴다 (`summarizeCredits(roadmap, courses).total`).
- `ProgressBars` 에 선택 prop `checkHref?: string` 을 더한다. 있으면 막대 아래 오른쪽에 [졸업요건 자세히 보기] 링크를 그린다.
- S21 `RoadmapEditor` 는 `checkHref={`/plan/${roadmap.id}/check`}` 를 넘긴다. S22는 넘기지 않는다 (자기 화면이라).
- 막대 안 글은 바꾸지 않는다.

**1-4. 이수구분별 표** (SCREENS S22 '이수구분별 표', '트랙별')
- 트랙마다 표 하나. 1트랙, 2트랙이 있으면 2트랙. 표 제목 = 트랙 이름(`tracks.csv` name, 없으면 track_id).
- 행: 전공기초(전기)·전공필수(전필)·전공선택(전선)은 `CreditSummary.track1/track2.byCategory` 의 `완료 / 계획 포함`. 교양·비교과 행은 두 칸을 합쳐 "아직 데이터가 없어요".
- 트랙의 `hasData` 가 false 면 표 대신 "이 트랙의 교육과정 데이터가 아직 없어요".
- 표 아래 한 줄씩: "기타 과목 ○학점(계획 포함 ○학점)은 총 학점에만 들어가요" (`otherCourses`, 0이면 줄을 빼기), "총 학점 완료 ○ · 계획 포함 ○" (`total`).
- 알림 (해당할 때만, 표 아래):
  - `sharedCourses`: "두 트랙에 모두 있는 과목 ○개는 두 트랙에 다 더했어요. 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요." + 과목 이름 목록 (항목의 `courseName`)
  - `needsCheck`: "내 1·2트랙 교육과정에 없는 과목 ○개 — 확인 필요" + 과목 이름 목록
  - `dataIssues`: "학교 데이터 확인 필요" + 각 "과목 이름: `message`" (과목 이름은 로드맵의 같은 과목 코드 교과에서, 없으면 과목 코드)
- 표는 `<table>` 에 `<caption>`, 머리 칸 `<th scope>` 을 쓴다. 375px에서 가로로 넘치지 않게 열은 '이수구분·완료·계획 포함' 셋만 둔다.

**1-5. 요건 카드**
- 고르기 `applicableRequirements(requirements, admissionYear, track1Id, track2Id)` (순수 함수):
  - `applies_from <= 입학년도` 이고 (`applies_until` 이 없거나 `입학년도 <= applies_until`)
  - `applies_track` 이 `ALL` 이거나 로드맵의 1트랙·2트랙과 같은 행
  - 순서: 종류 `총학점 → 전공 → 교양 → 비교과 → 비학점`, 같은 종류 안에서는 `ALL` 먼저, 그다음 1트랙, 2트랙, 그다음 파일 순서
- 카드 제목 `requirementTitle(row, tracks)`: 종류 이름. `applies_track` 이 `ALL` 이 아니면 " · 트랙 이름"을 붙인다 (예: "전공 · 빅데이터트랙"). 비학점은 "비학점 요건".
- 학점·포인트 카드 (총학점·전공·교양·비교과)
  - "필요 ○학점" (비교과는 "필요 ○포인트")
  - 판정이 있으면(`judgement.ready` 이고 그 `ruleId` 가 있으면): `완료 ○ / 계획 포함 ○` (`earned` 가 null 이면 "아직 셀 데이터가 없어요") + 상태 글
    - `met` "충족" / `short` "부족" / `risk` "졸업 위험" / `null` "아직 판정할 데이터가 없어요"
    - 상태는 글자로 쓴다. 색만으로 나누지 않는다 (색을 쓰면 글자와 함께).
  - 판정이 없으면: "판정 준비 중" 한 줄. 완료·계획 포함 숫자를 이 카드에서 따로 계산하지 않는다 (위 표와 막대에 있음).
  - `judgement.ready` 이고 `riskComputed` 가 false 면 카드 목록 위에 한 번: "학기당 최대 학점 정보가 없어 졸업 위험은 아직 계산하지 않아요" (SCREENS 4장 문구)
- 비학점 카드: 조건 문장(`value`) + 체크박스 "달성했어요" + 출처. 자동 판정하지 않는다.
  - 처음 값은 `getNonCreditChecks()[rule_id] === true`. 바꾸면 바로 `setNonCreditCheck(rule_id, checked)`.
  - 저장 실패: 체크를 되돌리고 카드 안에 "저장하지 못했어요. 다시 눌러 주세요." 저장 중에는 그 체크박스만 잠근다.
  - 저장된 체크 중 지금 요건에 없는 `rule_id` 는 보여 주지도 지우지도 않는다.
- 모든 카드 아래 작게: "출처" 링크(`source`, 새 탭, `rel="noreferrer"`) · "기준일 YYYY-MM-DD"(`as_of`) · `note` 가 있으면 그 글.
- 비었을 때
  - 기본 정보(입학년도)가 없으면 카드 자리에 "입학년도를 알려 주면 내 졸업요건을 보여 줘요" + [기본 정보 입력하기](`/me`). 위 표는 그대로 보여 준다 (입학년도가 필요 없음).
  - 고른 행이 0개면 "내 입학년도의 졸업요건 데이터가 아직 없어요" (SCREENS S22 문구).

**1-6. 화면 배치**
- 위에서부터: [로드맵 편집으로] → 제목 → 막대 → 요건 카드 → 이수구분별 표.
- 1024px 이상은 요건 카드 한 줄 2개, 그보다 좁으면 한 줄 1개. 트랙 표는 768px 이상 나란히 2개.
- 다른 학생과 비교(T-039)는 만들지 않는다.

### 테스트 (1부) — `tests/roadmap/checkView.test.ts` (새)
- `applicableRequirements`
  - 입학년도 경계: `applies_from` 같은 해 포함, 한 해 전 제외. `applies_until` 같은 해 포함, 한 해 뒤 제외. `applies_until` 없음 = 끝없음.
  - `ALL`·1트랙·2트랙 행 포함, 다른 트랙 행 제외. 2트랙이 null 이면 1트랙과 `ALL` 만.
  - 순서 (종류 → ALL·1트랙·2트랙 → 파일 순서).
  - 다른 해 행만 있으면 빈 배열 (대신하지 않음).
- `requirementTitle`: ALL·트랙 이름·트랙 이름 없을 때 track_id·비학점.
- 카드 보기 함수 (이름은 Codex가 정함. 예: `requirementCardView(row, judgement)`)
  - 판정 없음 → "판정 준비 중". `ready: true` 인데 그 ruleId 없음 → 같은 결과.
  - `met`·`short`·`risk`·`null` 글, `earned: null` 글, 비교과 단위 "포인트".
- 표 보기 함수 (예: `creditTableRows(trackSummary)`)
  - 전기·전필·전선 숫자, 교양·비교과는 '데이터 없음' 표시(0 아님), `hasData: false`.
- 가짜 요건 행은 `tests/fixtures/rules/requirements.fake.csv` 처럼 `FAKE-` 이름과 `https://example.com/fake` 출처를 쓴다. 학교 숫자를 지어내지 않는다.

### 건드릴 파일 (1부)
- `app/(plan)/plan/[roadmapId]/check/page.tsx` (새)
- `components/roadmap/CheckScreen.tsx` (새). 컴포넌트는 파일 하나에 하나(AGENTS 8장): 트랙 표 `CreditTable.tsx`, 학점·포인트 카드 `RequirementCard.tsx`, 비학점 카드 `NonCreditCard.tsx` (새)
- `components/roadmap/ProgressBars.tsx` (`checkHref` prop), `components/roadmap/RoadmapEditor.tsx` (`checkHref` 한 줄)
- `lib/roadmap/checkView.ts` (새), `lib/roadmap/index.ts` (export)
- `tests/roadmap/checkView.test.ts` (새)

---

## 2부: 부족 요건마다 다음 행동 + 마이크로디그리 (`feat/T-008-fill-actions`, 1부 브랜치 위)

### 해야 할 일
- 2번 타입에 필드를 더한다 (1부 값은 그대로):
  - `RequirementJudgement.fillCategories: CourseCategory[]` — 이 요건을 채울 수 있는 이수구분. 모르면 빈 배열.
  - `RequirementJudgement.shortBy: number | null` — 계획 포함 기준으로 모자란 학점. 충족이면 0, 모르면 null.
  - `CheckJudgement` 의 `ready: true` 쪽에 `microDegrees: MicroDegreeProgress[]` 를 더한다. `MicroDegreeProgress = { mdId: string; earned: CreditPair; required: number | null; needsApplication: boolean }`.
- `short`·`risk` 카드에 다음 행동 (SCREENS S22 '다음 행동')
  - `fillCategories` 가 있으면: "○학점 더 필요해요" + 그 이수구분 과목 중 **로드맵에 아직 없는** 과목 목록 (1·2트랙 `courses.csv`, 권장 학년·학기 순). 과목마다 [로드맵에 넣기] → 넣을 학기 고르기 → T-004 `addItem` 으로 넣고 저장. 넣은 뒤 알림은 S21과 같은 모양 ("○○ 항목을 1학년 1학기에 넣었어요 [되돌리기]").
  - `fillCategories` 가 비었으면(교양·비교과 등): "○학점 더 필요해요" + 출처 링크만.
  - `risk`: [계획 다시 짜기] → `/plan/[roadmapId]`.
- 마이크로디그리 칸 (`microDegrees` 가 있을 때만): 이름(`micro_degrees.csv`), `완료 / 계획 포함 / 필요`, `needsApplication` 이면 "신청해야 인정돼요" + 출처 링크.
- 넣을 과목 목록·학기 목록 계산은 `checkView.ts` 순수 함수 + 테스트. 넣을 학기 목록은 S21과 같은 `visibleTermsWithItems`.

### 건드릴 파일 (2부)
- `lib/roadmap/checkView.ts`, `components/roadmap/CheckScreen.tsx`(와 1부에서 나눈 파일), `app/(plan)/plan/[roadmapId]/check/page.tsx` (`micro_degrees` 넘기기), `tests/roadmap/checkView.test.ts`

---

## 3부: T-007 판정 결과 연결 (`feat/T-008-judgement`) — T-007이 main에 들어온 뒤

- T-007 결과를 2번 `CheckJudgement` 로 바꾸는 순수 함수 하나 (`lib/roadmap/checkView.ts`) + 테스트.
- 페이지가 `JUDGEMENT_NOT_READY` 대신 이 값을 넘긴다. 판정은 브라우저에서 로드맵이 바뀔 때마다 다시 한다 (T-007이 순수 함수라는 전제).
- T-007 결과에 2번에 없는 정보가 있으면(근거 행 등) 이 지시서를 먼저 고친 뒤 화면에 더한다.
- S21 맨 위 막대의 "필요 학점은 졸업요건 계산이 준비되면 보여요"도 이때 바꾼다 (T-007 지시서가 정한 달성률 값으로).
- T-027 4부([부족한 것만 보기])도 이 결과를 같이 쓸 수 있는지 확인한다.

---

## 건드리면 안 되는 파일 (1~3부 공통)
- `data/rules/**` (데이터 담당 관리)
- `lib/rules/**` (T-005 결과 타입은 고정, T-007 파일은 kyu0lee 담당)
- `lib/data/**`, `lib/db/**`, `app/api/**`, `app/me/**`, `supabase/**`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json` (필요하면 멈추고 질문)
- `app/zz-preview/**`

## 필요한 데이터
- `requirements.csv` 전체 열, `courses.csv`·`tracks.csv` (2부는 `micro_degrees.csv` 도)
- 지금 main 의 `data/rules/` 에는 CSV가 없다. 그래서 개발 서버에서는 '학교 데이터 없음' 상태가 나온다. 판정·데이터가 있는 화면은 테스트와 사람이 쓰는 임시 미리 보기로 확인한다. 데이터를 지어내 `data/rules/` 에 넣지 않는다.

## 완료 조건
- [ ] (1부) S21 막대 아래 [졸업요건 자세히 보기] → S22. S22 맨 위 [로드맵 편집으로] → S21.
- [ ] (1부) 트랙별 표의 전기·전필·전선 숫자가 `summarizeCredits` 결과와 같고, 교양·비교과는 "아직 데이터가 없어요"다.
- [ ] (1부) 판정이 없으면 모든 학점 카드에 "판정 준비 중", 가짜 판정을 넘기면 상태 글이 2번 타입대로 나온다.
- [ ] (1부) 비학점 체크가 새로 고침 뒤에도 남고, 저장 실패 때 되돌아간다.
- [ ] (1부) 입학년도 없음·요건 행 0개·학교 데이터 없음·로드맵 없음 글이 위와 같다.
- [ ] 375px 에서 가로로 넘치지 않는다. 키보드로 링크·체크박스에 닿는다.
- [ ] `tests/roadmap/checkView.test.ts` 가 위 테스트를 담고 통과한다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (build 는 사람이 돌림)
- [ ] 화면 사진을 PR에 붙인다 (PC·375px, 판정 없음·가짜 판정 있음·데이터 없음). 사진은 사람이 찍는다.
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 충족·부족·졸업 위험을 화면에서 계산하기, 필요 학점과 합계 비교하기 (T-007)
- 학교 규정·과목·학점·요건 숫자 지어내기, 다른 해 요건으로 대신하기
- 교양·비교과를 0으로 그리기
- 다른 학생과 비교 칸 (T-039)
- 요청 범위 밖 리팩터링, 패키지 추가

## 사람이 확인할 점 (리뷰 때)
1. (kyu0lee) 2번 입력 타입이 T-007에서 낼 결과로 바꿔 넣기 쉬운 모양인지. 다르게 낼 생각이면 알려 주면 3부에서 이쪽을 고친다.
2. 요건 카드 순서(종류 → ALL·1트랙·2트랙)와 제목 규칙.
3. 비교과 요건 단위를 "포인트"로 쓴 것 (`requirements.csv` 에 단위 열이 없음).
4. 판정이 없을 때 학점 카드에 숫자를 안 쓰고 "판정 준비 중"만 쓰는 것.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
