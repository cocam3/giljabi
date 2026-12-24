# 작업지시서 T-044: 채우기는 두 트랙 모두, 찾다 추천 → 로드맵 → 판정 한 번에

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 ③). 시연 한 줄 이야기 "희망 직무 입력 → AI가 1·2트랙 조합 추천(근거) → 로드맵 자동 채우기 → 졸업 판정까지 3분"의 가운데 부분.

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽)
- 확인: 2junewoo (`components/roadmap` 담당)
- 브랜치: `feat/T-044-fill-both`
- 선행: **T-043 1부 merge 뒤** (두 트랙을 채우면 공유 과목 계산이 맞아야 의미가 있음). 12/26 테스트 뒤 merge

## 목표 (한두 문장)
[권장 과목 채우기]가 1·2트랙 권장 과목을 모두 넣는다. 찾다 결과에서 버튼 하나로 "추천 1·2위 조합 로드맵 만들기 → 채우기 → 졸업요건 보기"까지 이어진다.

## 배경
- 지금 채우기는 1트랙만 넣는다 (`components/roadmap/RoadmapEditor.tsx` `fillCourses`, T-006). AI응용 조합은 2트랙이 0학점으로 남는다.
- 찾다 S11 카드는 트랙 하나로 로드맵을 만든다 (T-012). 2트랙은 비어 있다.

## 해야 할 일
1. `lib/roadmap/prefill.ts`: `recommendedCourseItemsForTracks(courses, [track1Id, track2Id], makeId)` 를 더한다. 1트랙 → 2트랙 순서로 권장 학기 그대로 넣고, **같은 과목 코드는 한 번만**(먼저 나온 1트랙 행). 같은 과목이 1트랙과 2트랙에서 권장 학기가 다르면 1트랙 학기를 쓴다. 기존 `recommendedCourseItems` 는 남긴다.
2. `RoadmapEditor.tsx` 채우기 안내 문구: 2트랙이 있으면 "1·2트랙 권장 과목을 학기 칸에 미리 채울까요?", 없으면 지금 문구. 채운 뒤 한 줄 안내 "1트랙 n개 · 2트랙 m개 · 두 트랙 공통 k개를 넣었어요".
3. 찾다 S11(`components/find/FindResult.tsx`): 추천이 2개 이상이면 맨 위에 **[추천 1·2위로 로드맵 만들기]** 버튼. 이름 "{1위} + {2위} 로드맵"(40자 안), `track1Id` 1위, `track2Id` 2위, `career` 입력한 직무(공고 탭이면 빈 값). 기존 카드별 [이 트랙으로 로드맵 만들기]는 그대로.
4. 그 버튼으로 만든 로드맵은 S21을 열 때 **채우기 질문 없이 바로 두 트랙을 채우고**, 위에 "졸업요건 판정 보기 →"(S22 링크)를 크게 보여 준다. 방법: 만들 때 항목을 채운 상태로 저장한다 (URL 매개변수나 전역 상태로 넘기지 않는다).
5. 추천 근거: 버튼 아래에 두 트랙의 추천 이유 첫 줄을 한 줄씩 보여 준다 (이미 받은 AI 응답 값만, 새 AI 호출 없음).

## 건드릴 파일
- `lib/roadmap/prefill.ts`, `tests/roadmap/prefill.test.ts`
- `components/roadmap/RoadmapEditor.tsx`, `components/roadmap/PrefillPrompt.tsx`
- `components/find/FindResult.tsx`, `lib/ai/find/view.ts`(로드맵 값 만드는 순수 함수), `tests/ai/findView.test.ts`

## 건드리면 안 되는 파일
- `data/rules/**`, `supabase/**`, `lib/rules/**`
- AI 스키마·가드레일·프롬프트(`lib/ai/find/*schema*`, `lib/ai/client.ts`), `app/api/**`
- `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- `data/rules/courses.csv` 권장 학년·학기 (이미 있음)

## 완료 조건
- [ ] 빅데이터 + 웹공학 채우기: 항목 수 = 두 트랙 과목 코드 합집합 수 (같은 코드 두 번 없음)
- [ ] AI응용 + 빅데이터 채우기: 두 트랙 모두 전공 계획 학점이 0이 아니다
- [ ] 2트랙 미정 로드맵은 지금과 같은 결과 (1트랙만)
- [ ] 찾다 결과 → [추천 1·2위로 로드맵 만들기] → S21에 두 트랙 과목이 이미 들어 있고 S22 링크가 보인다. 추천이 1개면 버튼이 없다
- [ ] 테스트: 합집합·학기 충돌·빈 트랙·항목 상한(T-040 200개)을 넘을 때 넘는 항목은 넣지 않고 안내
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (AI 출력 트랙은 지금처럼 `data/rules` 목록과 대조된 것만)

## 하지 말 것
- 새 AI 호출이나 프롬프트 바꾸기
- 과목·학점 지어내기, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (조합 10개의 채운 항목 수 표)
- 막힌 점·사람이 결정해야 할 점
