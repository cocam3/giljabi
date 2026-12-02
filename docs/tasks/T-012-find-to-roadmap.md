# 작업지시서 T-012: 찾다 → 로드맵 연결 [이 트랙으로 로드맵 만들기]

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-02 작성 (임솔 시험 기간, ROADMAP 순서대로 진행). ROADMAP: **12/14까지 안 되면 찾다는 사용성 테스트에서 뺀다.**

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo (리뷰 순환 임솔 → 2junewoo, `components/roadmap` 담당이기도 함)
- 브랜치: `feat/T-012-find-to-roadmap`
- 선행: T-011(#43, 버튼 자리), T-006 1부(#31, `components/roadmap/useRoadmapRepository.ts`). **둘 다 main에 merge된 뒤 시작한다.** (#31의 저장소 훅을 따로 만들지 않기 위해)

## 목표 (한두 문장)
S11 추천 카드의 [이 트랙으로 로드맵 만들기]를 누르면, 1트랙 = 그 트랙, 희망 진로 = 입력한 직무로 채운 새 로드맵이 이 기기에 저장되고 S21 편집 화면(`/plan/[roadmapId]`)으로 간다.

## 배경
- `docs/SCREENS.md` S10·S11 '바뀐 점', 5장 이동 흐름(S11 → S21).
- 로그인하지 않은 학생도 끝까지 된다 (이 기기 저장). 로그인 시 서버 저장은 T-028이 `useRoadmapRepository` 한 곳을 바꿔서 붙인다.

## 해야 할 일
1. **새 로드맵 값 만들기 (순수 함수)** — `lib/ai/find/view.ts` 에 `roadmapInputFromRecommendation(rec, jobTitle)`
   - `name`: `"{트랙 이름} 로드맵"`. 40자를 넘으면 트랙 이름을 줄여 `…` 을 붙여 40자 안에 맞춘다 (글자 단위, 이모지 안 깨짐).
   - `track1Id`: `rec.track_id`, `track2Id`: `null`
   - `career`: 직무 탭에서 입력한 직무(앞뒤 공백 제거, 100자 이하). 공고 탭이었으면 `""` (공고 원문은 로드맵에 넣지 않는다).
   - 결과는 `validateNewRoadmapInput`(T-006 `lib/roadmap/view.ts`)를 통과해야 한다. 통과 못 하면 버튼을 누를 수 없고 이유를 보여 준다.
2. **버튼** — `components/find/TrackRecommendation.tsx`
   - T-011의 비활성 자리를 실제 버튼으로. 누르면 `useRoadmapRepository()` 로 `createRoadmap` → `saveRoadmap` → `router.push("/plan/{id}")`.
   - 저장 중에는 "만드는 중…", 실패하면 `RoadmapStorageError.message` 를 카드 안에 보여 주고 화면에 머문다.
   - 같은 트랙으로 이미 만든 로드맵이 있어도 새로 만든다 (여러 로드맵 허용, SCREENS 확정). 단 한 번 누른 뒤 저장이 끝날 때까지 다시 누를 수 없다.
3. **직무 전달** — `components/find/FindForm.tsx` → `FindResult` → `TrackRecommendation`
   - 결과를 받을 때 쓴 탭과 직무 값을 함께 넘긴다 (상태로만, 저장·URL 금지).

## 건드릴 파일
- `lib/ai/find/view.ts`, `tests/ai/findView.test.ts`
- `components/find/TrackRecommendation.tsx`, `components/find/FindResult.tsx`, `components/find/FindForm.tsx`

## 건드리면 안 되는 파일
- `components/roadmap/**`, `lib/roadmap/**` (2junewoo, import만)
- `app/(plan)/**`, `lib/data/**`, `lib/db/**`, `data/rules/**`, `supabase/**`
- T-009 스키마·가드레일·`lib/ai/client.ts`, `app/api/**`
- `package.json`, 설정 파일, `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`

## 필요한 데이터
없음 (추천 응답의 `track_id`·`track_name` 만 씀).

## 완료 조건
- [ ] 개발 서버(키·데이터 없이, T-011 가짜 경로)에서 직무 "데이터 분석가" → 추천 카드 [이 트랙으로 로드맵 만들기] → `/plan/{id}` 로 이동하고, `/plan` 목록에 "가짜트랙A 로드맵", 희망 진로 "데이터 분석가"가 보인다
- [ ] 공고 탭으로 만든 로드맵은 희망 진로가 비어 있다 (공고 원문이 저장되지 않음)
- [ ] `tests/ai/findView.test.ts`: 이름 40자 경계(트랙 이름 37자·38자·이모지), 직무 101자 → 100자 이하 처리, 공고 탭 → `career: ""`, 결과가 `validateNewRoadmapInput` 통과
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 위반 없음 (공고 원문 저장 금지)

## 하지 말 것
- 저장소를 컴포넌트 안에서 직접 만들기 (`createLocalRepository` 직접 호출 금지, 훅만)
- 2트랙 자동 채우기, 추천 과목을 로드맵에 미리 넣기 (S21의 미리 채우기가 따로 있음)
- 패키지 추가, 범위 밖 리팩터링

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (테스트 개수, 네 명령의 마지막 출력 줄)
- 막힌 점·사람이 결정해야 할 점
