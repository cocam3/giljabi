# 작업지시서 T-041: 추천 카드에서 트랙 상세로 가기

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-20 작성. 결정: 임솔 2026-12-20 (PENDING P-09 A). **#80(트랙 상세 화면)이 merge된 뒤 시작한다.**

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 담당)
- 확인: 2junewoo (리뷰 순환)
- 브랜치: `feat/T-041-find-track-link`

## 목표 (한두 문장)
추천 결과(S11)에서 트랙 이름을 누르면 트랙 상세(S03)로 가서, 로드맵을 만들기 전에 교육과정을 본다.

## 해야 할 일
1. `components/find/TrackRecommendation.tsx`: 카드 제목의 트랙 이름을 `/tracks/${encodeURIComponent(track_id)}` 링크로 바꾼다. 제목 단계(`h3`)는 그대로 둔다.
2. 다른 화면으로 가면 입력과 추천 결과가 사라진다. 그래서 **새 탭**으로 열고 `rel="noopener"`, 화면 읽기용 "(새 탭)"을 붙인다. 입력 내용을 주소나 저장소에 남겨서 되돌리려고 하지 않는다 (공고 원문은 저장하지 않는다는 약속).

## 건드릴 파일
- `components/find/TrackRecommendation.tsx`
- 링크 주소를 만드는 함수가 필요하면 `lib/ai/find/view.ts` 와 그 테스트

## 건드리면 안 되는 파일
- `data/rules/**`, `app/tracks/**`, `components/tracks/**`, `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- 없음

## 완료 조건
- [ ] 추천 카드의 트랙 이름을 누르면 그 트랙 상세가 새 탭으로 열리고, 원래 탭의 입력과 결과가 그대로다
- [ ] 키보드로 갈 수 있고 초점 테두리가 보인다. 누를 수 있는 높이 44px 이상, 375px에서 가로 스크롤 없음
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- [다른 트랙과 비교] 버튼 (T-032에서 한다), 요청 범위 밖 리팩터링, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록 / 완료 조건 체크 결과 / 막힌 점·사람이 결정해야 할 점
