# 작업지시서 T-048: 심사위원용 "로그인 없이 바로 써 보기"와 예시 로드맵 한 번에 열기

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 4. 1/4 제출 준비). e-class 과제란에 웹앱 링크를 내므로, 심사위원이 링크 하나로 바로 핵심 화면을 본다.

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽)
- 확인: 2junewoo
- 브랜치: `feat/T-048-judge-demo`
- 선행: T-037 1부(#85, 예시 데이터 생성 함수). 버튼 자리는 T-047 홈이 merge되기 전에는 지금 홈 맨 위에 둔다

## 목표 (한두 문장)
첫 화면의 [로그인 없이 바로 써 보기]를 누르면, 예시 데이터로 채운 로드맵 하나가 이 기기에 만들어지고 S21이 열린다. 화면 위에는 "예시 데이터" 표시가 계속 보인다.

## 배경
- 지금 예시 학생(`as=demo`)은 개발 서버에서만 되고 배포에서는 503이다 (T-037). 배포에서 로그인 없이 쓰려면 이 기기 저장소(localStorage)에 예시 로드맵을 넣는 길이 필요하다.
- 예시 로드맵은 T-037 생성 함수(`lib/db/demo/generate.ts`)의 시나리오 ①을 쓴다. 과목은 `data/rules` CSV에서만 나온다.

## 해야 할 일
1. `app/api/demo-roadmap/route.ts` (GET, 로그인 불필요): 규칙 데이터를 읽어 `generateDemoData(rules, { seed: 고정값, now })` 의 시나리오 ① 로드맵 하나를 `roadmapSchema` 로 검사해 돌려준다. 개인정보 필드 없음. AI 호출 없음.
2. `components/DemoStartButton.tsx`: 누르면 위 API → 로드맵 이름을 "예시 로드맵 (예시 데이터)"로 → `useRoadmapRepository()` 로 이 기기에 저장 → `/plan/{id}`. 이미 예시 로드맵이 있으면 새로 만들지 않고 그것을 연다 (이름으로 찾지 말고 저장 시 붙인 표시로 찾는다. 표시 방법은 로드맵 형식을 바꾸지 않는 쪽으로 제안하고, 형식을 바꿔야 하면 멈추고 보고).
3. 예시 로드맵을 연 S21·S22 위에 "예시 데이터로 보는 중" 띠 (`DemoDataBanner` 와 같은 모양). 로그인한 학생에게는 서버에 올리지 않는다 (이 기기에만).
4. 홈 맨 위(지금 홈)에 버튼. T-047이 merge되면 그 1번 칸 옆으로 옮긴다.
5. `/me` 지우기 버튼은 예시 로드맵도 지운다 (지금 동작 확인만).

## 건드릴 파일
- `app/api/demo-roadmap/route.ts`(새), `components/DemoStartButton.tsx`(새), `app/page.tsx`(버튼 한 줄)
- 예시 표시 띠를 붙일 곳 (S21·S22 위, `components/roadmap/` 한두 줄이면 PR 설명에 이유)
- `tests/api/demoRoadmap.test.ts`

## 건드리면 안 되는 파일
- `lib/db/demo/**` 생성 규칙 (가져다 쓰기만), `lib/db/devAuth.ts`(개발 서버 예시 로그인은 그대로)
- `data/rules/**`, `supabase/**`, `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- 이미 있는 `data/rules` 5개 트랙

## 완료 조건
- [ ] 배포와 같은 `next build && next start` 에서 로그인 없이: 홈 → [로그인 없이 바로 써 보기] → S21(예시 로드맵, 예시 표시) → S22 판정 숫자
- [ ] 두 번 눌러도 예시 로드맵이 하나다
- [ ] API 결과에 `data/rules` 에 없는 과목 코드가 없다 (테스트)
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 예시 로드맵을 서버(Supabase)에 저장하기, 공개 로드맵으로 올리기
- 과목·학점 지어내기, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록, 홈·S21 스크린샷
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
