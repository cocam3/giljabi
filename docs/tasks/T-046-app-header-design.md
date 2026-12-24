# 작업지시서 T-046: 모든 화면 위 공통 메뉴 + 디자인 값 한 곳

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 2. UI 정리, SCREENS 확정 26, `docs/DESIGN.md`).

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽: 공통 틀·디자인 통일)
- 확인: 2junewoo
- 브랜치: `feat/T-046-app-header`
- 12/26 테스트 뒤 merge. T-047(홈 대시보드, 2junewoo)보다 먼저 merge해서 2junewoo가 이 틀 위에서 작업하게 한다

## 목표 (한두 문장)
어느 화면에서든 맨 위 메뉴로 홈과 찾다·짜다·지키다, 내 정보/로그인으로 갈 수 있다. 색·글자·간격 값은 한 곳에서 정해 모든 화면이 같은 값을 쓴다.

## 배경
- 지금 홈은 카드 3개뿐이고, 다른 화면에는 홈으로 돌아갈 길이 없거나 화면마다 다르다 (찾다는 "홈" 링크 하나).
- Tailwind 4라 설정 파일이 없고 `app/globals.css` 의 `@import "tailwindcss";` 한 줄뿐이다. 디자인 값은 여기 `@theme` 에 둔다 (새 설정 파일을 만들지 않는다).

## 해야 할 일
1. `app/globals.css`: `docs/DESIGN.md` 2장의 값을 `@theme` 로 정의한다 (색 이름 `brand`·`brand-strong`·`surface` 등, 지금 쓰는 emerald·slate 값 그대로 연결). 값을 바꾸지 않고 이름만 붙이는 것이 목표다.
2. `components/AppHeader.tsx` (새 파일, 서버 컴포넌트 + 메뉴 여닫기만 클라이언트):
   - 왼쪽 로고 글자 "길잡이" → `/`
   - 메뉴: 찾다 `/find` · 짜다 `/plan` · 지키다 `/guard`. 지금 화면이 속한 메뉴에 `aria-current="page"` 와 밑줄
   - 오른쪽: 로그인 안 했으면 [로그인], 했으면 [내 정보] → `/me`. 로그인 여부는 지금 `/me` 화면이 쓰는 방법 그대로 쓴다 (새 API 만들지 않음)
   - 폭 768px 미만: 로고 + [메뉴] 버튼(햄버거). 누르면 아래로 펼침, `aria-expanded`, Esc로 닫힘, 메뉴를 누르면 닫힘
   - 키보드만으로 모든 메뉴에 갈 수 있고 포커스 테두리가 보인다
3. `app/layout.tsx`: `DemoDataBanner` 아래에 `AppHeader`. 본문 맨 앞 "본문으로 건너뛰기" 링크.
4. 화면마다 따로 있던 "홈" 링크(`app/(find)/find/page.tsx` 등)는 지운다. 화면 내용은 바꾸지 않는다.
5. 관리자 화면(`/admin`)은 메뉴에 넣지 않는다.

## 건드릴 파일
- `app/globals.css`, `app/layout.tsx`, `components/AppHeader.tsx`(새), `components/AppHeaderMenu.tsx`(새, 클라이언트 부분)
- 각 화면의 "홈" 링크 줄만 (`app/(find)/find/page.tsx` 등)
- `tests/components/` 에 메뉴 열고 닫기·현재 메뉴 표시 테스트 (지금 테스트 환경으로 되는 만큼. 안 되면 순수 함수로 현재 메뉴 판정만 테스트)

## 건드리면 안 되는 파일
- `app/page.tsx` 홈 내용 (T-047, 2junewoo)
- `components/roadmap/**`, `lib/**` (import만)
- `data/rules/**`, `supabase/**`, `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- 없음

## 완료 조건
- [ ] `/`, `/find`, `/plan`, `/plan/[id]`, `/plan/[id]/check`, `/guard`, `/roadmaps`, `/tracks/[id]`, `/me` 맨 위에 같은 메뉴가 있고 현재 메뉴가 표시된다
- [ ] 375px: 햄버거로 접히고 가로 스크롤 없음. 1280px: 한 줄
- [ ] 로그인 전 [로그인], 로그인 후 [내 정보]
- [ ] 화면 색이 바뀌지 않았다 (merge 전·후 스크린샷 비교)
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (메뉴에 이메일을 보여 주지 않는다)

## 하지 말 것
- CSS 프레임워크·아이콘 패키지 추가 (햄버거는 글자 또는 SVG 세 줄)
- 화면 내용 바꾸기, 요청 범위 밖 리팩터링

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록, 375px·1280px 스크린샷 (홈·S21·S22)
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
