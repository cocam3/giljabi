# 작업지시서 T-005: 학점 합계 엔진

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환이자 T-007에서 이 결과를 받는 사람)
- 브랜치: `feat/T-005-credit-sum`
- 선행 작업: T-002, T-004 (merge 됨)
- 마감: 2026-12-04 (T-007이 12/07까지 이 결과를 씀)

## 목표 (한두 문장)
로드맵 하나와 교육과정 데이터(`courses.csv`)를 받아 **이수구분별·트랙별·학기별 학점 합계**를 낸다. 완료한 것과 계획까지 넣은 것을 나눠서 낸다.
화면은 만들지 않는다. T-006(학기 칸 합계)·T-007(졸업요건 판정·달성률)·T-008(S22 이수구분별 표)이 이 결과를 쓴다.

## 배경
- `docs/SCREENS.md` 2장 확정 10(기타 과목은 총 학점에만), 6장 S21(학기 학점 합계), S22(이수구분별 표, 트랙별 나눔, 두 트랙 중복 인정은 계산하지 않음), 9장 4·6(복수 트랙 규정·교양 목록은 데이터 필요).
- `docs/DECISIONS.md` 2026-11-27: T-005 → T-007 → 화면으로 넘기는 결과 타입은 각 지시서에서 먼저 정한다. **이 지시서의 결과 타입(2번)이 T-007의 입력이다.** 구현 중 바꿔야 하면 멈추고 kyu0lee에게 알린다.
- T-005는 **더하기만** 한다. 어느 이수구분이 '전공' 요건에 들어가는지, 요건을 채웠는지는 학교 규정이라 T-007이 `requirements.csv` 로 판정한다. T-005는 `requirements.csv` 를 읽지 않는다.

## 해야 할 일

### 1. 함수 — `lib/rules/credits.ts`

```ts
export function summarizeCredits(roadmap: Roadmap, courses: readonly Course[]): CreditSummary;
```

- 같은 입력이면 항상 같은 결과를 내는 **순수 함수**다. 입력을 바꾸지 않는다. 시각·난수·AI를 쓰지 않는다 (AGENTS 4-1).
- `lib/rules` 는 브라우저(S21)에서도 쓴다. 그래서 import는 아래만 쓴다.
  - 타입: `@/lib/data/schemas` 의 `Course` (`@/lib/data` 는 `node:fs` 를 끌고 오므로 금지)
  - 타입·상수: `@/lib/roadmap/schema` 의 `Roadmap`·`RoadmapItem`, `@/lib/roadmap/terms` 의 `TermKey`·`TERM_ORDER`
- `courses` 는 화면이 서버에서 `loadRules()` 로 읽어 넘겨준다. T-005는 데이터를 읽지 않는다.
- `profile`(지금 학년·학기)은 쓰지 않는다. 완료 여부는 항목의 `completed` 값만 본다.

### 2. 결과 타입 — `lib/rules/credits.ts` 에서 export

아래를 **이름·모양 그대로** 만든다. 주석도 그대로 옮긴다.

```ts
import type { Course } from "@/lib/data/schemas";
import type { TermKey } from "@/lib/roadmap/terms";

/** 교육과정 데이터의 이수구분. courses.csv category 와 같다. */
export type CourseCategory = Course["category"]; // "전기" | "전필" | "전선"

/**
 * 학점 두 가지.
 * - completed: 완료 체크한 항목만
 * - withPlanned: 완료 + 아직 안 한 계획 모두 (S21·S22의 '계획 포함')
 * 늘 completed <= withPlanned 이다.
 */
export interface CreditPair {
  completed: number;
  withPlanned: number;
}

/** 트랙 하나의 이수구분별 합계. 두 트랙 사이 중복 인정은 계산하지 않는다 (SCREENS S22). */
export interface TrackCreditSummary {
  trackId: string;
  /** courses.csv 에 이 트랙 행이 하나라도 있는지. false 면 화면은 '아직 데이터가 없어요' */
  hasData: boolean;
  byCategory: Record<CourseCategory, CreditPair>;
}

/**
 * 항목 하나의 학점을 어디서 가져왔는지.
 * - data: courses.csv 에서 찾은 학점
 * - snapshot: courses.csv 에서 못 찾아 항목에 저장된 사본 학점을 씀 (needsCheck 에도 들어감)
 * - entered: 기타 과목. 학생이 직접 입력한 학점
 */
export type ItemCreditSource = "data" | "snapshot" | "entered";

/** 학점이 있는 항목(교과·기타 과목) 하나의 계산 근거. 화면의 '확인 필요' 표시와 T-007 근거에 쓴다. */
export interface ItemCredit {
  itemId: string;
  kind: "course" | "otherCourse";
  term: TermKey;
  completed: boolean;
  /** 총 학점·학기 합계에 넣은 학점. 중복 항목이면 0 */
  credits: number;
  creditSource: ItemCreditSource;
  /** 1트랙 교육과정에서의 이수구분. 없으면 null (기타 과목은 늘 null) */
  track1Category: CourseCategory | null;
  /** 2트랙 교육과정에서의 이수구분. 2트랙이 없거나 교육과정에 없으면 null */
  track2Category: CourseCategory | null;
  /** 같은 과목 코드 항목이 앞에 이미 있으면 그 항목 id. 이 항목은 세지 않는다 */
  duplicateOf: string | null;
}

export interface CreditSummary {
  /** 졸업 총 학점용. 교과 + 기타 과목, 과목마다 한 번만 */
  total: CreditPair;
  /** 기타 과목만. total 에는 들어가고 트랙 이수구분에는 안 들어간다 (확정 10) */
  otherCourses: CreditPair;
  track1: TrackCreditSummary;
  /** 로드맵의 track2Id 가 null 이면 null */
  track2: TrackCreditSummary | null;
  /** 학기 칸 16개(TERM_ORDER) 모두 키가 있다. 항목이 없는 칸은 0 */
  byTerm: Record<TermKey, CreditPair>;
  /** 로드맵 items 순서 그대로. 교과·기타 과목만 (비교과·학사제도·교외활동은 학점이 없어 뺀다) */
  items: ItemCredit[];
  /** 1·2트랙 어느 교육과정에도 없는 교과. 화면은 '확인 필요' 표시 (S20 복사 뒤 트랙 변경 등) */
  needsCheck: { itemId: string; courseCode: string }[];
  /** 1·2트랙 교육과정에 모두 있는 교과. 두 트랙에 다 더했다. 화면은 '중복 인정 규정 데이터 없음' 표시 */
  sharedCourses: { itemId: string; courseCode: string }[];
  /** courses.csv 쪽 문제. 같은 트랙·과목 코드 행이 여러 개인데 이수구분이나 학점이 다를 때 */
  dataIssues: { trackId: string; courseCode: string; message: string }[];
}
```

- **교양·비교과 학점은 결과에 없다.** `courses.csv` 의 category는 전기·전필·전선뿐이라 교양 과목을 가려낼 수 없고(SCREENS 9장 6), 비교과 항목에는 학점이 없다. S22 표의 교양·비교과 칸은 T-008이 '아직 데이터가 없어요'로 그린다. 0으로 내보내지 않는 이유는 0이 '안 들었다'로 읽히기 때문이다.
- **전기+전필+전선을 합친 '전공 합계'를 만들지 않는다.** 어느 이수구분이 전공 요건에 들어가는지는 T-007이 정한다.

### 3. 계산 규칙

**과목 찾기**
- 교과 항목은 **로드맵의 `track1Id`·`track2Id` 와 `courseCode`** 로 `courses` 에서 찾는다. 항목의 `trackId`(고른 트랙)는 트랙별 합계에 쓰지 않는다.
  - 1트랙 교육과정에 그 코드가 있으면 `track1.byCategory[그 행의 category]` 에 더한다. 2트랙도 따로 똑같이 한다.
  - 두 트랙 모두에 있으면 두 트랙 모두에 더하고 `sharedCourses` 에 넣는다.
  - 어디에도 없으면 트랙 합계에는 넣지 않고 `needsCheck` 에 넣는다.
- 그래서 로드맵을 복사해 2트랙을 바꾸면 새 트랙 교육과정에 없는 과목이 `needsCheck` 로 바뀐다 (S20 "인정되지 않는 과목에 '확인 필요'").

**학점 정하기** (총 학점·학기 합계·`ItemCredit.credits` 에 쓰는 값)
- 트랙별 합계에는 **그 트랙 행의 학점**을 쓴다.
- 총 학점·학기 합계에는 아래 순서로 처음 찾은 학점을 쓴다.
  1. 항목의 `trackId` 행
  2. 1트랙 행
  3. 2트랙 행
  4. 셋 다 없으면 항목에 저장된 사본 `credits` (`creditSource: "snapshot"`)
- `needsCheck` 는 **로드맵의 1·2트랙 교육과정에 없는가**로 정하고, 학점 출처와 따로 본다.
  - 복사 뒤 2트랙을 바꾼 로드맵이면 옛 트랙 행이 `courses` 에 남아 있다. 이때는 1순위(항목 `trackId` 행)로 학점을 찾으므로 `creditSource: "data"` 이면서 `needsCheck` 에 들어간다.
  - `courses` 어디에도 없으면 `creditSource: "snapshot"` 이면서 `needsCheck` 에 들어간다.
- 항목의 사본 학점이 데이터와 달라도 데이터를 쓴다. 사본은 데이터에 없을 때만 쓴다.
- 기타 과목은 항목의 `credits` 를 쓴다 (`creditSource: "entered"`). `total`·`otherCourses`·`byTerm` 에 더하고 트랙 합계에는 넣지 않는다.

**같은 트랙에 같은 과목 코드 행이 여러 개일 때** (T-002 로더는 이 중복을 검사하지 않는다)
- `courses` 배열에서 **처음 나온 행**을 쓴다.
- 그 행들끼리 `category` 나 `credits` 가 다르면 `dataIssues` 에 한 번 넣는다. 둘 다 같으면(학년만 다른 등) 넣지 않는다.

**로드맵 안에 같은 과목 코드 교과가 둘 이상일 때** (`addItem` 이 막지만 직접 고친 값이나 옛 데이터에서 생길 수 있음)
- `TERM_ORDER` 순서가 빠른 것, 같은 학기면 `items` 배열에서 앞에 있는 것 하나만 센다.
- 나머지는 `credits: 0`, `duplicateOf: 센 항목의 id` 로 `items` 에 남기고 어느 합계에도 넣지 않는다.
  - `track1Category`·`track2Category`·`creditSource` 는 센 항목과 같게 채운다 (화면이 이수구분을 보여 줄 수 있게).
  - `needsCheck`·`sharedCourses` 에는 넣지 않는다. 센 항목만 들어간다.
- 재수강 처리 규정은 데이터가 없어 다루지 않는다.

**그 밖**
- 계절 학기 칸 항목도 똑같이 센다. `showSeasonal` 이 `false` 여도 센다 (보이기 설정일 뿐이다).
- 학점이 소수일 수 있다 (`0.5` 등). 모든 합계는 더한 뒤 `Math.round(x * 100) / 100` 으로 맞춘다.
- 트랙에 `courses` 행이 하나도 없으면 `hasData: false`, `byCategory` 는 모두 0이다.
- `courses` 가 빈 배열이면 교과는 모두 `needsCheck`, 두 트랙 모두 `hasData: false` 다. 예외를 던지지 않는다.

### 4. 내보내기 — `lib/rules/index.ts`
- 지금 `export {};` 만 있다. `summarizeCredits` 와 2번 타입을 모두 export 한다.
- 파일 위 주석 `// 졸업요건 규칙 엔진 자리. 순수 함수만, AI 호출 금지.` 는 남긴다.
- T-007 파일(kyu0lee)이 같은 `index.ts` 에 export를 더할 것이다. 지금 파일을 통째로 다시 쓰지 말고 줄을 더하는 식으로 고친다.

### 5. 테스트 — `tests/rules/credits.test.ts`
- 가짜 데이터만 쓴다. `Course` 객체를 테스트 파일 안에서 만든다. 트랙은 `FAKE-CR-T1`·`FAKE-CR-T2`, 과목은 `FAKE-CR101` 처럼 한다.
- 기존 `tests/fixtures/rules/*.fake.csv` 는 T-002 테스트가 쓰므로 고치지 않는다.
- 로드맵은 `createRoadmap`·`addItem`·`setCompleted`(`@/lib/roadmap/ops`)로 만들거나 `roadmapSchema.parse` 를 통과한 객체로 만든다. ID·시각은 고정한다.

케이스:
- **기본**: 1트랙만, 전기 3학점 1과목·전필 3학점 1과목·전선 2학점 1과목. 전기 과목만 완료 → `byCategory.전기 = { completed: 3, withPlanned: 3 }`, `전필 = { 0, 3 }`, `total = { 3, 8 }`
- **빈 로드맵**: 모든 합계 0, `byTerm` 키 16개, `items`·`needsCheck`·`sharedCourses`·`dataIssues` 빈 배열
- **기타 과목**: 학점 2 완료 → `total`·`otherCourses`·`byTerm` 에는 2, 트랙 `byCategory` 는 0, `creditSource: "entered"`
- **학점 없는 항목**: 비교과·학사제도·교외활동만 있으면 합계 0이고 `items` 에 없음
- **2트랙 없음**: `track2Id: null` → `track2 === null`
- **두 트랙에 다 있는 과목**: 1트랙에서는 전필, 2트랙에서는 전선 → 두 트랙에 각각 더해지고 `total` 에는 한 번, `sharedCourses` 에 들어감
- **트랙 변경 뒤 확인 필요 (옛 트랙 행 있음)**: 항목 `trackId` = `FAKE-CR-T3`(로드맵 트랙 아님), `courses` 에 T3 행만 있음 → 트랙 합계 0, `total` 에는 T3 행 학점, `creditSource: "data"`, `needsCheck` 에 들어감
- **어디에도 없는 교과**: `courses` 어디에도 그 코드가 없음 → 트랙 합계 0, `total` 에는 사본 학점, `creditSource: "snapshot"`, `needsCheck` 에 들어감
- **학점 출처 우선순위**: 같은 코드가 1트랙 3학점, 2트랙 2학점이고 항목 `trackId` = 2트랙 → `total` 에 2, `track1.byCategory` 에 3, `track2.byCategory` 에 2
- **사본과 데이터가 다름**: 항목 사본 3학점, 데이터 2학점 → 2를 씀
- **같은 트랙 중복 행**: 처음 행을 쓰고, 이수구분이 다르면 `dataIssues` 1개. 두 행이 같으면 `dataIssues` 없음
- **로드맵 안 중복 교과**: `2-1` 과 `1-1` 에 같은 코드 → `1-1` 것만 셈, `2-1` 것은 `credits: 0`, `duplicateOf` 가 `1-1` 항목 id, 이수구분은 `1-1` 것과 같음. 두 트랙에 다 있는 코드로 해서 `sharedCourses` 에 한 번만 들어가는지도 본다
- **계절 학기**: `showSeasonal: false` 인데 `1-S` 에 항목 → `byTerm["1-S"]` 와 `total` 에 들어감
- **소수 학점**: 0.1 + 0.2 → `0.3`
- **트랙 데이터 없음**: `courses` 에 1트랙 행이 없음 → `track1.hasData === false`
- **courses 빈 배열**: 예외 없이 교과가 모두 `needsCheck`
- **입력 불변**: `Object.freeze` 한 로드맵·courses 로 불러도 예외 없음, 같은 입력 두 번 → `toEqual` 같은 결과
- **불변식**: 위 케이스마다 모든 `CreditPair` 에서 `completed <= withPlanned`

## 건드릴 파일
- `lib/rules/credits.ts` (새 파일)
- `lib/rules/index.ts` (export 추가)
- `tests/rules/credits.test.ts` (새 파일)

## 건드리면 안 되는 파일
- `data/rules/**` (기획 담당 관리)
- `lib/data/**` (T-002 영역. 타입만 import)
- `lib/roadmap/**` (T-004 영역. import만)
- T-007 파일 (kyu0lee, `lib/rules` 안 다른 파일)
- `app/**`, `components/**` (화면은 T-006·T-008)
- `tests/fixtures/**`
- `package.json`, `package-lock.json` — **새 패키지 없음**
- `next.config.*`, `tsconfig.json`, `vitest.config.mts`, `eslint.config.*`
- `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`

## 필요한 데이터
- 실제 학교 데이터는 필요 없다. 가짜 데이터로 만들고 실제 데이터 대조는 T-007(12/14)에서 한다.
- 지금 데이터로는 못 하는 것 (데이터가 생기면 새 작업으로):
  - 교양 학점 (SCREENS 9장 6)
  - 두 트랙 사이 중복 인정 (SCREENS 9장 4)
  - 재수강 처리

## 완료 조건
- [ ] 5번 테스트가 모두 있고 통과한다.
- [ ] 2번 타입이 이름·모양 그대로 export 된다.
- [ ] `lib/rules/credits.ts` 가 `@/lib/data`(index)·`node:*` 를 import 하지 않는다.
- [ ] 결과에 교양·전공 합계 필드가 없다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (lint는 경고도 실패)
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 학교 규정·과목·학점 지어내기 (테스트도 가짜 값만)
- 졸업요건 판정·달성률·학기 학점 상한 검사 (T-007)
- `requirements.csv`·`micro_degrees.csv` 읽기
- 화면·컴포넌트 만들기
- 새 패키지 추가, 범위 밖 리팩터링

## 사람이 확인할 점 (리뷰 때)
1. **두 트랙에 다 있는 과목을 두 트랙 모두에 더하는 것.** 학교 규정상 한쪽에만 인정되면 판정이 너무 후하게 나온다. 규정 데이터(T-003 6-3)가 생기기 전까지 `sharedCourses` 로 표시만 한다.
2. **로드맵의 1·2트랙 교육과정에 없는 교과도 총 학점에는 넣는 것.** 트랙을 바꿔도 들은 과목은 졸업 총 학점에 남는다고 봤다. 빼야 하면 `total` 에서 제외하고 `needsCheck` 만 남긴다.
3. **트랙 합계는 로드맵 트랙 기준**이고 항목의 `trackId` 는 학점 출처 순서에만 쓰는 것.
4. (kyu0lee) T-007에서 이 타입으로 졸업학점·전공 요건·학기 상한을 판정할 수 있는지. 특히 `byTerm` 이 학기 상한 검사에 충분한지, 전공 요건에 들어갈 이수구분을 T-007이 고르는 것.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
