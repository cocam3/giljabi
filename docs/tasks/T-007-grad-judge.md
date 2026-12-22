# 작업지시서 T-007: 졸업요건 판정 엔진

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-21 임솔 설계. 담당을 kyu0lee에서 임솔로 옮겼다 (`docs/DECISIONS.md` 2026-12-21).

## 담당
- 지시서 작성·리뷰: Claude
- 구현: Codex
- 확인: 2junewoo (T-008 3부에서 이 결과를 화면에 잇는다)
- 실제 데이터 대조: kyu0lee (merge 뒤 따로 이슈)
- 브랜치: `feat/T-007-grad-judge`
- 마감: 12/22 merge

## 목표 (한두 문장)
로드맵 하나와 입학년도, 학교 규칙 데이터를 넣으면 졸업요건마다 **충족 / 계획대로면 충족 / 부족 / 판정할 데이터 없음**과 모자란 학점, 근거 행을 돌려준다. S22 요건 카드와 S21 맨 위 막대가 이 결과를 쓴다.

## 배경
- 짜다 단계의 중심 계산이다 (SCREENS S21·S22). 지금 S22 요건 카드는 판정 엔진이 없어 '판정 준비 중'만 보인다.
- 학점 합계는 T-005 `summarizeCredits` (`lib/rules/credits.ts`)가 이미 센다. 같은 과목 중복, 두 트랙에 모두 있는 과목, 기타 과목 처리도 거기서 끝난다. **이 작업은 학점을 다시 세지 않고, 합계와 요건 행을 비교만 한다.**
- 화면 쪽 입력 타입은 T-008의 `CheckJudgement` (`lib/roadmap/checkView.ts`, PR #81, 아직 main 아님)다. 이 결과는 그 타입으로 **바로 바꿀 수 있는 모양**으로 만든다. 바꾸는 함수와 `"planned"` 상태 추가는 T-008 3부(2junewoo) 일이다.
- AGENTS 4-1: `lib/rules` 는 순수 함수, AI 호출 금지. 데이터에 없는 요건(교양 학점, 비교과 포인트, 학기 최대 학점, 마이크로디그리 필요 학점)은 지어내지 않고 `null` 로 둔다.

## 해야 할 일

### 1. 결과 타입 (`lib/rules/graduation.ts`)

```ts
import type { RuleData } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap/schema";
import { summarizeCredits, type CourseCategory, type CreditPair, type CreditSummary } from "./credits";

/** met = 완료만으로 충족 / planned = 계획대로 하면 충족 / short = 계획을 다 해도 부족 */
export type GraduationStatus = "met" | "planned" | "short";

export type CreditRequirementType = "총학점" | "전공" | "교양" | "비교과";

export interface RequirementResult {
  /** requirements.csv rule_id */
  ruleId: string;
  type: CreditRequirementType;
  /** requirements.csv value (학점, 비교과는 포인트) */
  required: number;
  /** 완료 / 계획 포함. 셀 데이터가 없으면 null */
  earned: CreditPair | null;
  /** null = 판정할 데이터가 없음 */
  status: GraduationStatus | null;
  /** max(0, required - earned.withPlanned). earned 가 null 이면 null */
  shortBy: number | null;
  /** 이 요건을 채울 수 있는 이수구분. 모르면 빈 배열 */
  fillCategories: CourseCategory[];
  basis: {
    source: string;
    asOf: string;
    /** requirements.csv note 와 이 엔진이 붙인 설명. 둘 다 없으면 null */
    note: string | null;
  };
}

export interface MicroDegreeResult {
  mdId: string;
  earned: CreditPair;
  /** micro_degrees.csv 에 필요 학점 열이 없다. 늘 null */
  required: null;
  needsApplication: boolean;
}

export interface GraduationProgress {
  /** 총학점 요건이 없으면 null. 두 값 모두 0~1 */
  graduationCredits: { completedRatio: number; plannedRatio: number } | null;
  /** 비교과 포인트 데이터가 없다. 늘 null */
  nonCurricularPoints: null;
  /** 모든 종류의 로드맵 항목. done = completed 가 true 인 항목 수 */
  roadmapItems: { done: number; total: number };
}

export interface GraduationResult {
  requirements: RequirementResult[];
  /** 학기 최대 학점 데이터가 없어 졸업 위험("risk")은 계산하지 않는다. 늘 false */
  riskComputed: false;
  microDegrees: MicroDegreeResult[];
  progress: GraduationProgress;
  /** 판정에 쓴 T-005 결과. 화면이 다시 세지 않게 같이 돌려준다 */
  credits: CreditSummary;
  /** 학생에게 보여 줄 짧은 안내. 쉬운 말로 */
  notes: string[];
}

export interface JudgeGraduationInput {
  roadmap: Roadmap;
  /** 기본 정보(S01)의 입학년도. 아직 입력하지 않았으면 null */
  admissionYear: number | null;
  rules: RuleData;
}

export function judgeGraduation(input: JudgeGraduationInput): GraduationResult;
```

- `import type { Roadmap }` 은 T-005(`credits.ts`)처럼 써도 된다. **그 밖의 `lib/roadmap` 코드(특히 PR #81 `checkView.ts` 의 `applicableRequirements`)는 import 하지 않는다.** `lib/roadmap` 이 `lib/rules` 를 import 하므로 반대 방향 import가 생기면 안 된다.
- 위 이름과 필드는 바꾸지 않는다. 도움 함수는 `graduation.ts` 안에서 `export` 하지 않아도 된다. 요건 고르기 함수만 테스트하기 쉽게 `export function selectRequirements(...)` 로 내보내도 된다.

### 2. 순서
1. `const credits = summarizeCredits(input.roadmap, input.rules.courses)` 를 **한 번만** 부른다. 이 값 말고는 학점을 더하지 않는다.
2. 요건을 고른다 (3번).
3. 요건마다 판정한다 (4·5번).
4. 마이크로디그리 (6번), 진행률 (7번), 안내 문구 (8번).

### 3. 요건 고르기
- `admissionYear === null` 이면 요건을 고르지 않는다. `requirements: []`, `progress.graduationCredits: null`, 안내 "입학년도가 없어 졸업요건을 고르지 못했어요. 기본 정보에서 입학년도를 넣어 주세요". 마이크로디그리와 `roadmapItems` 는 그대로 계산한다.
- 남기는 행:
  - `applies_from <= admissionYear`, 그리고 `applies_until` 이 비었거나(`undefined`) `admissionYear <= applies_until`
  - `applies_track` 이 `"ALL"` 이거나 `roadmap.track1Id`, 또는 (`track2Id` 가 null이 아니면) `roadmap.track2Id` 와 같음
  - `type !== "비학점"` (비학점은 화면이 체크박스로 따로 다룬다)
- 순서: 종류(총학점 → 전공 → 교양 → 비교과) → 트랙(ALL → 1트랙 → 2트랙) → CSV 원래 순서. PR #81 `applicableRequirements` 와 같은 순서다.
- 남는 행이 하나도 없으면 안내 "이 입학년도와 트랙에 맞는 졸업요건 데이터가 아직 없어요".

### 4. 상태와 모자란 학점 (모든 종류 공통)
`required = row.value`, `earned = { completed: c, withPlanned: w }` 일 때
- `c >= required` → `"met"`
- `c < required <= w` → `"planned"`
- `w < required` → `"short"`
- `shortBy = max(0, required - w)`. 소수 둘째 자리에서 반올림한다 (T-005와 같은 `Math.round(x * 100) / 100`).
- `earned === null` 이면 `status: null`, `shortBy: null`.
- `required === 0` 이면 빈 로드맵도 `"met"`, `shortBy: 0`.

### 5. 종류별 `earned`·`fillCategories`·`basis.note`
| 종류 | `applies_track` | `earned` | `fillCategories` |
|---|---|---|---|
| 총학점 | 무엇이든 | `credits.total` | `["전기","전필","전선"]` |
| 전공 | 1트랙 또는 2트랙 id | 그 트랙 `byCategory` 의 전기+전필+전선 (완료끼리, 계획 포함끼리). 그 트랙 `hasData === false` 면 `null` | `["전기","전필","전선"]` |
| 전공 | `ALL` | 아래 'ALL 전공' | `["전기","전필","전선"]` |
| 교양 | 무엇이든 | `null` (교양 과목 목록 데이터 없음) | `[]` |
| 비교과 | 무엇이든 | `null` (비교과 포인트 데이터 없음) | `[]` |

- 트랙 합계에 기타 과목은 들어가지 않는다 (T-005가 이미 그렇게 센다). 총학점에는 들어간다.
- 두 트랙에 모두 있는 과목은 T-005처럼 두 트랙 모두에 들어간 값을 그대로 쓴다. 중복 인정 규정 데이터가 없으므로 여기서 빼거나 나누지 않는다.
- **ALL 전공**: 1트랙과 (있으면) 2트랙 각각에 같은 `required` 로 4번 판정을 한 뒤, **더 모자란 트랙의 값 하나**를 결과로 쓴다.
  - 더 모자란 쪽: 상태가 나쁜 쪽(`short` > `planned` > `met`) → 같으면 `withPlanned` 가 작은 쪽 → 같으면 `completed` 가 작은 쪽 → 같으면 1트랙.
  - 2트랙이 없으면 1트랙 값.
  - 판정에 쓸 트랙 중 하나라도 `hasData === false` 면 `earned: null`, `status: null` (다른 트랙만 보고 충족이라 하지 않는다).
  - `basis.note` 에 기준 트랙을 붙인다: `판정 기준: {트랙 이름}`. 트랙 이름은 `rules.tracks` 에서 `track_id` 로 찾고, 없으면 id를 쓴다. 데이터 없는 트랙 때문에 null이면 `{트랙 이름} 교육과정 데이터가 없어 판정하지 않았어요`.
- `basis.note`: CSV `note` 와 위 설명이 둘 다 있으면 `" · "` 로 잇는다. 둘 다 없으면 `null`. `basis.source`·`basis.asOf` 는 그 요건 행의 `source`·`as_of`.

### 6. 마이크로디그리
- `rules.micro_degrees` 의 `md_id` 마다 결과 하나. 순서는 CSV에서 그 `md_id` 가 처음 나온 순서. `needsApplication` 은 그 `md_id` 의 첫 행 값.
- `micro_degrees.csv` 에는 과목 코드가 없어 **과목 이름으로 맞춘다.** 비교 전에 양쪽 모두 앞뒤 공백을 지우고 연속 공백을 공백 하나로 바꾼다 (`/\s+/g` → `" "`). 그 밖의 정리(대소문자, 괄호, 특수문자)는 하지 않는다.
- 맞출 항목: `credits.items` 의 항목(교과·기타 과목). 이름은 `roadmap.items` 에서 같은 `itemId` 를 찾아 교과는 `courseName`, 기타 과목은 `name`.
- 합계: 맞은 항목의 `credits.items[].credits` (중복 항목은 이미 0)를 `completed` 면 완료와 계획 포함에, 아니면 계획 포함에만 더한다. `micro_degrees.csv` 의 `credits` 열은 쓰지 않는다.
- 한 `md_id` 안에 같은 이름 행이 여러 개여도 항목 하나는 한 번만 센다. 항목 하나가 여러 `md_id` 에 맞으면 각각에 센다.
- `required: null` (필요 학점 데이터 없음).

### 7. 진행률 (S21 맨 위 막대용)
- `graduationCredits`: 고른 요건 중 `type === "총학점"` 인 행. 없으면 `null`.
  - 여러 개면 `value` 가 가장 큰 행을 쓰고 안내 "총학점 기준이 여러 개라 가장 큰 값으로 계산했어요"를 넣는다.
  - `completedRatio = min(1, total.completed / required)`, `plannedRatio = min(1, total.withPlanned / required)`. `required === 0` 이면 둘 다 1.
- `nonCurricularPoints: null`
- `roadmapItems`: `roadmap.items` 전체 (교과·기타 과목·비교과·학사제도·교외활동). `done` 은 `completed === true` 인 개수. 같은 과목이 두 번 있어도 항목 수는 그대로 센다 (학점과 다름).

### 8. 안내 문구 (`notes`)
위에 적은 것만 넣는다. 순서는 나온 순서. 같은 문구를 두 번 넣지 않는다. 확인 필요 과목·중복 인정 안내는 T-008이 `credits` 로 이미 보여 주므로 여기 넣지 않는다.

### 9. `lib/rules/index.ts`
`judgeGraduation` (그리고 내보냈다면 `selectRequirements`)과 1번의 타입을 export 한 줄씩 더한다. 기존 줄은 고치지 않는다.

### 10. 테스트 (`tests/rules/graduation.test.ts`)
- 데이터: `tests/fixtures/rules` 를 `loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" })` 로 읽는 케이스 하나 이상 + 테스트 안에서 만든 `RuleData` 객체. **테스트 안의 값도 모두 가짜**로 쓴다 (`FAKE-` 접두어, `https://example.com/fake`, 실제 과목명·학점·트랙명 금지). `tests/fixtures/rules/*.fake.csv` 는 다른 테스트가 쓰므로 고치지 않는다.
- 로드맵은 테스트 안에서 만든다 (`roadmapSchema.parse` 로 만들거나 기존 `tests/rules/credits.test.ts` 의 만드는 방법을 따른다).
- 반드시 넣을 케이스
  1. 완료 학점이 필요 학점과 **딱 같음** → `met`, `shortBy 0`
  2. 완료·계획 포함 모두 **1 모자람** → `short`, `shortBy 1`
  3. **빈 로드맵**: `required > 0` 이면 `short`, `shortBy = required` / `required === 0` 이면 `met`, 진행률 1
  4. **0학점 과목**만 있음 → 학점 0으로 판정
  5. 완료는 모자라지만 계획 포함이면 충족 → `planned`, `shortBy 0`
  6. `applies_from`·`applies_until` 경계: 입학년도가 딱 시작 연도, 딱 끝 연도면 포함. 시작-1, 끝+1이면 제외. `applies_until` 이 비면 끝없음
  7. 다른 트랙(`applies_track` 이 1·2트랙 어느 것도 아님) 요건은 결과에 없음
  8. 2트랙 없음(`track2Id: null`): ALL 전공이 1트랙만으로 판정
  9. ALL 전공, 두 트랙 중 더 모자란 쪽이 결과이고 `basis.note` 에 그 트랙 이름
  10. 같은 과목 코드를 두 학기에 넣어도 한 번만 셈 (T-005 경유)
  11. 교육과정 데이터 없는 트랙(`hasData false`)의 전공 요건 → `earned null`, `status null`. ALL 전공에서 한 트랙만 데이터 없음 → null
  12. 교양·비교과 → `earned null`, `status null`, `fillCategories []`
  13. 비학점 행은 결과에 없음
  14. `admissionYear: null` → `requirements []`, 안내 문구, 마이크로디그리는 계산됨
  15. 마이크로디그리: 이름 앞뒤·연속 공백 차이가 있어도 맞음. 공백 말고 다른 차이면 안 맞음. 중복 항목은 0. 완료/계획 나눔. `needsApplication` 이 CSV 값
  16. 총학점 행이 없으면 `graduationCredits null`. 진행률이 1을 넘지 않음
  17. `roadmapItems`: 다섯 종류 항목을 섞어 개수 확인
  18. 같은 입력으로 두 번 부르면 `toEqual` 로 같은 결과, 입력 객체가 바뀌지 않음 (부르기 전 `structuredClone` 과 비교)

## 건드릴 파일
- `lib/rules/graduation.ts` — 새 파일. 판정
- `lib/rules/index.ts` — export 줄만 추가
- `tests/rules/graduation.test.ts` — 새 파일

## 건드리면 안 되는 파일
- `lib/rules/credits.ts` (T-005 결과 타입 고정. 고쳐야 할 것 같으면 멈추고 보고)
- `lib/roadmap/**`, `components/**`, `app/**` (화면 연결은 T-008 3부)
- `data/rules/**` (기획 담당 관리), `tests/fixtures/**`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json`, `eslint.config.*`, `vitest.config.*`

## 필요한 데이터
- `requirements.csv`: `rule_id`, `applies_from`, `applies_until`, `applies_track`, `type`, `value`, `note`, `source`, `as_of`
- `courses.csv`: T-005가 읽는 열 그대로
- `micro_degrees.csv`: `md_id`, `needs_application`, `course_name`
- `tracks.csv`: `track_id`, `name` (안내 문구의 트랙 이름)
- **데이터 필요 (지금 없음, 지어내지 않음)**: 교양 과목 목록, 비교과 포인트, 학기 최대 학점(졸업 위험), 마이크로디그리 필요 학점, 전공 세부 최소 학점(전기·전필·전선 각각), 두 트랙 중복 인정 규정, 상호인정 과목 처리. 이 엔진은 이것들을 `null` 이나 `riskComputed: false` 로 둔다.

## 완료 조건
- [ ] `judgeGraduation` 이 1번 타입 그대로의 결과를 돌려준다
- [ ] `summarizeCredits` 를 한 번만 부르고, 그 밖에서 학점을 더하지 않는다 (마이크로디그리 합계는 `credits.items` 값만 더함)
- [ ] `lib/rules/graduation.ts` 가 `lib/roadmap` 에서 `type` 말고는 import 하지 않는다
- [ ] 10번 테스트 18개 케이스가 모두 있다. 가짜 데이터만 쓴다
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (규칙 지어내기 없음, AI 호출 없음, 순수 함수)

## 하지 말 것
- 학교 규정·과목·학점·트랙 이름 지어내기. 테스트에도 실제 값 금지
- 교양·비교과·졸업 위험을 추측해서 판정하기
- `risk` 상태 만들기
- 화면·`lib/roadmap` 고치기, 패키지 추가, 요청 범위 밖 리팩터링
- 에러를 `try/catch` 로 삼키기, `any`·`@ts-ignore`

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (명령 4개 결과 포함)
- 지시서와 다르게 한 곳과 이유
- 막힌 점·사람이 결정해야 할 점

## 그다음 (merge 뒤, Claude가 챙김)
- 2junewoo에게 T-008 3부 요청: `CheckJudgement` 에 `"planned"` 상태("계획대로면 충족") 추가, `judgeGraduation` 결과 연결, S21 맨 위 막대에 `progress` 연결
- kyu0lee용 이슈: 판정 결과를 학교 기준과 맞춰 보는 체크리스트 (5개 트랙 × 예시 로드맵 2개)
- `docs/hsp/FINAL_REPORT.md` 메모: 판정하지 않는 것(교양, 비교과 포인트, 전공 세부 최소 학점, 상호인정, 졸업 위험)과 이유
