# 작업지시서 T-024: 트랙 상세 화면 (S03)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 한 PR로 끝낸다. T-032 트랙 조합 비교(임솔, 12/22~)가 이 화면을 쓰므로 **12/21까지** merge 한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환이자 `competencies.csv`·`courses.csv` 데이터 담당), 임솔 추가 (T-032에서 이 화면을 이어 씀)
- 브랜치: `feat/T-024-track-detail`
- 선행 작업: T-002 (merge 됨)
- 마감: 2026-12-21

## 목표 (한두 문장)
학생이 트랙 이름을 눌러 그 트랙의 운영 정보, 전공역량·관련 진로·자격증, 학년·학기별 교육과정을 한 화면에서 보고, [이 트랙으로 로드맵 만들기]로 바로 로드맵을 시작한다.

## 배경
- `docs/SCREENS.md` 6장 S03, 3장 화면 목록(S03 = 2순위, `/tracks/[track_id]`).
- 보여 줄 것은 **전부 `data/rules`** 다 (`tracks.csv`·`competencies.csv`·`courses.csv`). 화면이 값을 만들거나 고치지 않는다.
- [이 트랙으로 로드맵 만들기]는 찾다(T-012)의 같은 이름 버튼과 같은 결과를 낸다: 새 로드맵, 1트랙 = 이 트랙, 2트랙 없음 → 저장 → S21. 이름 규칙도 같다 (`"{트랙 이름} 로드맵"`, 40자를 넘으면 트랙 이름을 줄이고 `…`).
- [다른 트랙과 비교](→ S12)는 **이 작업에서 만들지 않는다.** S12(T-032)가 아직 없어 빈 주소로 가는 버튼이 되기 때문이다. T-032가 이 화면에 버튼을 더한다.
- 같은 과목이 두 학기에 있는 행(PENDING P-01)은 데이터에 있는 그대로 두 줄로 보여 준다.

## 해야 할 일

**1. 화면 판단 — `lib/roadmap/trackView.ts` (새, 순수 함수)**
```ts
import type { Competency, Course, Track } from "@/lib/data/schemas";
import type { NewRoadmapInput } from "./view";

/** 학년·학기 한 칸. 1-1 ~ 4-2 순서, 과목이 없는 칸은 빼지 않고 빈 배열 */
export interface CurriculumTerm { year: 1 | 2 | 3 | 4; semester: 1 | 2; label: string; courses: Course[] }
export function curriculumTerms(courses: readonly Course[], trackId: string): CurriculumTerm[];
export function trackCompetencies(competencies: readonly Competency[], trackId: string): Competency[];
export function newRoadmapInputForTrack(track: Track): NewRoadmapInput;
export function trackSources(track: Track, competencies: readonly Competency[], courses: readonly Course[]): { source: string; asOf: string }[];
```
- `curriculumTerms`: 그 트랙 행만. 칸 안 순서는 이수구분 전기 → 전필 → 전선, 그다음 원래 순서. `label` 은 "1학년 1학기".
- `trackCompetencies`: 그 트랙 행만, 원래 순서.
- `newRoadmapInputForTrack`: `{ name, track1Id: track.track_id, track2Id: null, career: "" }`. 이름 규칙은 배경 그대로 (`lib/ai/find/view.ts` `roadmapInputFromRecommendation` 과 같은 결과. 그 파일은 임솔 담당이라 import 해서 고치지 말고 같은 규칙을 이 파일에 둔다).
- `trackSources`: 세 파일에서 이 트랙 행의 `source`·`as_of` 를 모아 같은 쌍은 한 번만. 순서는 tracks → competencies → courses.

**2. 서버 페이지 — `app/tracks/[trackId]/page.tsx` (새)**
- S21 `app/(plan)/plan/[roadmapId]/page.tsx` 와 같은 모양(`Suspense` + 안쪽 async 컴포넌트, `loadPlanRules()`).
- 학교 데이터를 못 읽으면 "아직 학교 데이터가 없어요".
- 그 `track_id` 가 `tracks.csv` 에 없으면 "트랙을 찾을 수 없어요" + [트랙 찾기](`/find`) 링크.

**3. 화면 — `components/tracks/TrackDetail.tsx` (서버 컴포넌트) + `components/tracks/CreateRoadmapButton.tsx` (`"use client"`)**
- 위에서부터
  1. 트랙 이름(h1), 단과대학 · 주야간 · 운영 상태(`운영`/`모집중지` 글자 그대로)
  2. 모집중지면 "지금은 새로 선택할 수 없는 트랙이에요" (SCREENS S03 문구)
  3. [이 트랙으로 로드맵 만들기] — 운영 트랙만. 모집중지면 버튼을 그리지 않는다.
  4. 전공역량·관련 진로·자격증 (`competencies.csv`): 행마다 역량 / 관련 진로 / 자격증(없으면 그 줄을 빼기). 행이 없으면 "아직 데이터가 없어요".
  5. 학년·학기별 교육과정 표: 칸마다 제목("1학년 1학기") + 과목 목록(이수구분 · 과목명 · 과목 코드 · 학점). 과목이 없는 칸은 "이 학기 과목 데이터가 없어요". 트랙 행이 하나도 없으면 표 대신 "이 트랙의 교육과정 데이터가 아직 없어요".
  6. 출처·기준일: `trackSources` 결과를 "출처" 링크(새 탭, `rel="noreferrer"`) · "기준일 YYYY-MM-DD" 목록으로.
- `CreateRoadmapButton`: `useRoadmapRepository()` → `newRoadmapInputForTrack` → `validateNewRoadmapInput(input, tracks)` → `createRoadmap` → `saveRoadmap` → `router.push('/plan/{id}')`. 만드는 중에는 버튼을 잠그고 "만드는 중…". 실패하면 버튼 아래 `role="alert"` "로드맵을 만들지 못했어요. 다시 눌러 주세요." (`components/find/TrackRecommendation.tsx` 와 같은 흐름. 그 파일은 고치지 않는다)
- 375px 에서 가로 스크롤 없음(과목 표는 칸마다 목록으로, 긴 이름은 줄바꿈). 링크·버튼 높이 44px 이상, focus-visible 테두리.

**4. 들어오는 길 — S21 머리의 트랙 이름**
- `components/roadmap/RoadmapEditor.tsx` 머리의 "1트랙: ○○", "2트랙: ○○" 에서 트랙 이름을 `/tracks/{track_id}` 링크로 바꾼다. 트랙 데이터가 없을 때 글("○○ · 트랙 데이터 없음")과 "아직 미정"은 링크가 아니다. 다른 줄은 고치지 않는다.
- 찾다 추천 카드(S11)에서 들어오는 링크는 임솔 담당 폴더라 이 작업에서 넣지 않는다. PR 설명에 제안만 적는다.

## 테스트 — `tests/roadmap/trackView.test.ts` (새)
- `curriculumTerms`: 8칸 순서와 label, 빈 칸은 빈 배열, 다른 트랙 행 제외, 칸 안 이수구분 순서, 같은 과목 코드가 두 학기에 있으면 두 칸에 각각.
- `trackCompetencies`: 이 트랙만, 순서 유지, 없으면 [].
- `newRoadmapInputForTrack`: 짧은 이름, 40자 경계(정확히 40자는 그대로, 41자면 줄임), track2Id null, career "". 같은 트랙 이름으로 `roadmapInputFromRecommendation` 과 이름이 같은지 한 번 대조.
- `trackSources`: 중복 쌍 한 번, 순서.
- 값은 전부 `FAKE-` 가짜, 출처 `https://example.com/fake`. 학교 숫자를 지어내지 않는다.

## 건드릴 파일
- `lib/roadmap/trackView.ts` (새), `lib/roadmap/index.ts` (export)
- `app/tracks/[trackId]/page.tsx` (새)
- `components/tracks/TrackDetail.tsx`·`CreateRoadmapButton.tsx` (새)
- `components/roadmap/RoadmapEditor.tsx` (머리 트랙 이름 링크만)
- `tests/roadmap/trackView.test.ts` (새)

## 건드리면 안 되는 파일
- `data/rules/**`, `lib/rules/**`, `lib/data/**`, `lib/db/**`, `lib/ai/**`, `components/find/**`, `app/(find)/**`, `app/api/**`, `supabase/**`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json` (필요하면 멈추고 질문)
- `app/zz-preview/**`

## 필요한 데이터
- `tracks.csv` 전체 열, `competencies.csv` 전체 열, `courses.csv` 전체 열
- 지금 main 의 `data/rules/` 에는 CSV가 없다. 개발 서버에서는 '학교 데이터 없음'이 나오는 것이 맞다. 데이터를 지어내 `data/rules/` 에 넣지 않는다.

## 완료 조건
- [ ] `/tracks/{운영 트랙}` 에서 위 1~6이 보이고 [이 트랙으로 로드맵 만들기] → S21 에 1트랙이 이 트랙인 새 로드맵이 열린다.
- [ ] 모집중지 트랙은 안내 글이 있고 버튼이 없다. 없는 트랙·학교 데이터 없음 글이 위와 같다.
- [ ] S21 머리의 트랙 이름을 누르면 S03 으로 간다.
- [ ] `tests/roadmap/trackView.test.ts` 가 위 테스트를 담고 통과한다.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과 (build 는 사람이 돌림)
- [ ] 화면 사진을 PR에 붙인다 (PC·375px, 운영·모집중지·데이터 없음). 사진은 사람이 찍는다.
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 트랙·역량·과목·학점 지어내기, 데이터에 없는 교육목표 칸 만들기 (SCREENS 9장 5, 데이터 필요)
- [다른 트랙과 비교] 버튼 (T-032)
- 남의 담당 폴더 고치기, 패키지 추가, 범위 밖 리팩터링

## 사람이 확인할 점 (리뷰 때)
1. (임솔) [다른 트랙과 비교]를 T-032에서 더하는 것, S11 추천 카드에 트랙 상세 링크를 넣을지.
2. (kyu0lee) 역량·진로·자격증을 `competencies.csv` 행 단위로 보여 주는 모양이 데이터와 맞는지.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
