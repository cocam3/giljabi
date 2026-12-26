# 작업지시서 T-045: 판정 근거 보기 (왜 부족한지 + 어느 학교 페이지 기준인지)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 ④).

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽)
- 확인: 2junewoo (`components/roadmap` 담당, S22는 T-008)
- 브랜치: `feat/T-045-judgement-reason`
- 선행: T-043 1부 (공유 과목 계산이 바뀐 뒤의 숫자로 근거를 보여 줌). 12/26 테스트 뒤 merge

## 목표 (한두 문장)
S22 요건 카드마다 [근거 보기]를 열면, 그 판정이 어떤 숫자 비교로 나왔는지와 어느 학교 페이지(출처·기준일) 기준인지를 학생이 직접 확인할 수 있다.

## 배경
- 지금 S22 카드는 `필요 / 완료 / 계획 포함`, 상태, 출처 링크·기준일 한 줄을 보여 준다 (`components/roadmap/RequirementCard.tsx`). "왜 부족한지"(어느 이수구분이 모자란지, 어떤 과목이 세어졌는지)는 이수구분 표를 따로 읽어야 안다.
- 심사에서 "판정을 믿을 수 있나"를 보여 주는 장치다. 규칙 엔진 결과만 쓰고 AI를 쓰지 않는다.

## 해야 할 일
1. `lib/roadmap/checkView.ts`: `judgementReasonView(row, found, summary, roadmap, courses)` 순수 함수. 결과:
   - 비교 한 줄: "필요 39학점 · 계획 포함 21학점 → 18학점 부족" (숫자는 판정 결과 그대로)
   - 이수구분별 `완료 · 계획 포함` (판정 기준 트랙의 `summarizeCredits` 값). **이수구분별 필요 학점은 보여 주지 않는다**: `requirements.csv` 에 구분별 값 열이 없고 `note` 글에만 있으므로, `note` 는 글 그대로 보여 주고 숫자를 뽑아 내 비교하지 않는다
   - 이 요건에 세어진 과목 목록(과목명 · 이수구분 · 학점 · 학기 · 완료 여부). 공유 과목이 다른 트랙에 세어졌으면 "2트랙에 셈" 표시 (T-043)
   - 출처: 요건 행의 `source` 링크, `as_of`, 기준 설명(`note` 등 요건 행에 이미 있는 글)
   - 판정 기준 트랙(지금 "판정 기준: ○○트랙" 문구)과 그 트랙을 고른 이유 한 줄("두 트랙 중 더 모자란 쪽")
2. `RequirementCard.tsx`: [근거 보기] 펼치기(`<details>` 또는 버튼 + `aria-expanded`). 휴대폰 375px에서 가로 스크롤 없음.
3. 이수구분별 필요 학점 판정이 필요하면 "데이터 필요: requirements.csv 이수구분별 행"으로 보고만 한다 (지어내지 않음).

## 건드릴 파일
- `lib/roadmap/checkView.ts`, `tests/roadmap/checkView.test.ts`
- `components/roadmap/RequirementCard.tsx` (필요하면 새 컴포넌트 `components/roadmap/JudgementReason.tsx`)

## 건드리면 안 되는 파일
- `lib/rules/**` (판정 결과를 바꾸지 않는다. 필요한 값이 결과에 없으면 멈추고 보고)
- `data/rules/**`, `supabase/**`, `lib/ai/**`
- `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- `data/rules/requirements.csv` 의 `value`·`note`·`source`·`as_of` (이미 있는 것만)

## 완료 조건
- [ ] 빈 로드맵: 총학점·전공 카드 근거에 "0학점 → 130학점 부족" 같은 비교와 출처 링크가 보인다
- [ ] 계획만 넣은 로드맵: "계획대로면 충족" 카드의 근거에 세어진 과목 목록이 있다
- [ ] 경계값 테스트: 필요 학점과 계획 학점이 딱 같을 때 "0학점 부족"이 아니라 "충족", 판정 `null`(데이터 없음)이면 근거 대신 "판정할 데이터가 없어요"
- [ ] 출처 링크는 새 탭(`rel="noopener noreferrer"`), 링크 글자는 학교 페이지 이름 또는 "학교 페이지"
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- AI로 설명 만들기, 규정 문장 지어내기
- 요청 범위 밖 리팩터링, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록, 375px·1280px 스크린샷
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
