# 작업지시서 T-043: 두 트랙에 다 있는 과목은 한 트랙에만 세기

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 ②, DECISIONS 같은 날). 12/27~29 작업 1순위 다음(테스트 수정 다음).

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽)
- 확인: 2junewoo (`lib/roadmap`·`components/roadmap` 담당). 2부의 `supabase/` 는 Code Owner 승인(kyu0lee)도 받는다
- 브랜치: 1부 `feat/T-043-shared-once-engine`, 2부 `feat/T-043-shared-once-choice`
- **12/26 테스트가 끝날 때까지 main에 merge하지 않는다** (화면 숫자가 바뀜)

## 목표 (한두 문장)
1·2트랙 교육과정에 모두 있는 과목은 전공 학점을 **한 트랙에만** 센다. 기본은 1트랙이고, 학생이 과목마다 2트랙으로 바꿀 수 있다.

## 배경
- 지금 `summarizeCredits`(`lib/rules/credits.ts`)는 두 트랙에 다 있는 과목을 양쪽 트랙 합계에 다 더한다. 그래서 AI응용이 아닌 조합은 1트랙 권장 과목만 채워도 2트랙 전공이 "충족"으로 나온다 (12/23 배포 확인: 겹치는 과목 35~37개).
- 학교 규정(두 트랙 중복 인정 범위)은 아직 데이터가 없다. kyu0lee가 트랙가이드에서 출처를 찾는 중이다 (#117 "트랙 조합 분석"). **규정을 찾기 전까지는 "한 트랙에만 센다"가 임솔이 정한 보수적 기본값**이다. 규정이 오면 이 기본값을 바꾼다. 규정 숫자를 지어내지 않는다.

## 해야 할 일
### 1부 — 계산 (화면 문구 포함, 저장 형식은 그대로)
1. `lib/roadmap/schema.ts`: 교과 항목(`kind: "course"`)에 선택 필드 `countsFor: z.enum(["track1", "track2"]).optional()` 를 더한다. 없으면 `track1` 로 본다. 기존 저장값이 그대로 읽혀야 한다.
2. `lib/rules/credits.ts` `summarizeCredits`:
   - 1·2트랙 행이 모두 있는 과목은 `countsFor` 가 가리키는 트랙 합계에만 더한다. 다른 트랙에는 더하지 않는다.
   - `sharedCourses` 항목에 `countedIn: "track1" | "track2"` 를 더한다.
   - 한 트랙에만 있는 과목, 기타 과목, 총학점 계산은 바꾸지 않는다.
3. `lib/roadmap/checkView.ts` `creditNotices` 와 S22 문구: "두 트랙에 모두 있는 과목 N개는 한 트랙에만 셌어요 (1트랙 a개 · 2트랙 b개). 두 트랙 사이 중복 인정 규정 데이터는 아직 없어요."
4. `lib/rules/graduation.ts` 는 `summarizeCredits` 결과만 쓰므로 바꾸지 않는 것이 목표다. 바꿔야 하면 멈추고 보고한다.

### 2부 — 학생이 바꾸기 + 서버 저장
5. S21 항목 카드 메뉴(`components/roadmap/ItemCard.tsx`)에 공유 과목일 때만 "전공 학점을 셀 트랙: 1트랙 / 2트랙" 고르기. 바꾸면 S21 막대와 S22가 바로 다시 계산된다.
6. `lib/roadmap/ops.ts` 에 `setCountsFor(roadmap, itemId, value)` (순수 함수, 공유 과목이 아니면 실패 결과).
7. `supabase/migrations/20261227000000_item_counts_for.sql`: `roadmap_items` 에 `counts_for text null check (counts_for in ('track1','track2'))`. RLS는 기존 정책 그대로(새 열만). `lib/db` 서버 저장소의 읽기·쓰기 매핑에 더한다. **공개 로드맵 함수(`20261219000000_public_roadmaps.sql`)에는 넣지 않는다** (공개 항목은 학기·종류·이름만).

## 건드릴 파일
- 1부: `lib/roadmap/schema.ts`, `lib/rules/credits.ts`, `lib/roadmap/checkView.ts`, `components/roadmap/CheckScreen.tsx`(문구만), `tests/rules/credits.test.ts`, `tests/roadmap/checkView.test.ts`
- 2부: `components/roadmap/ItemCard.tsx`, `lib/roadmap/ops.ts`, `supabase/migrations/` 새 파일, `lib/db/` 서버 저장소 매핑, 관련 테스트

## 건드리면 안 되는 파일
- `data/rules/**`
- `package.json`, `next.config.*`, `tsconfig.json`
- `lib/ai/**`, `app/(find)/**`

## 필요한 데이터
- `data/rules/courses.csv` (이미 있음)
- **데이터 필요: 1·2트랙 사이 같은 과목의 중복 인정 규정 (학교 페이지 출처·기준일)**. 없으면 이 지시서의 기본값으로 진행하고 화면에 "규정 데이터 없음"을 계속 띄운다.

## 완료 조건
- [ ] 빅데이터 + 웹공학, 1트랙 권장 과목만 채운 로드맵: 2트랙(웹공학) 전공 계획 학점이 지금(111)보다 줄고, 겹치는 과목 학점은 1트랙에만 들어간다 (테스트는 가짜 데이터로 같은 상황을 만든다)
- [ ] 경계값 테스트: 공유 과목 0개 / 공유 과목만 있는 로드맵 / 2트랙 미정(`track2Id: null`) / `countsFor` 없는 옛 저장값 / `countsFor: "track2"`
- [ ] 같은 과목 코드가 로드맵에 두 번 있을 때(중복 항목) 지금처럼 한 번만 센다
- [ ] 2부: 메뉴로 바꾸면 S22 숫자가 바로 바뀌고, 로그인 상태에서 새로 고침해도 유지된다. 새 열에 RLS 검사(다른 사람 행 못 읽음)
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 중복 인정 학점 수를 지어내기 (예: "최대 ○학점까지")
- 총학점 계산 바꾸기 (과목 하나는 지금도 총학점에 한 번만 들어간다)
- 요청 범위 밖 리팩터링, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (5개 트랙 조합 10개의 2트랙 전공 계획 학점 바뀌기 전 → 뒤 표, 가짜 데이터가 아니라 `npm run dev` 화면에서 본 값)
- 막힌 점·사람이 결정해야 할 점
