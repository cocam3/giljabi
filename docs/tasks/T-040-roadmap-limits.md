# 작업지시서 T-040: 로드맵 수·항목 수 상한

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-20 작성. 결정: 임솔 2026-12-20 (PENDING P-08 2번, `docs/DECISIONS.md` 같은 날 행). 상한은 학교 규정이 아니라 우리가 정한 서비스 값이다.

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 담당)
- 확인: 2junewoo (리뷰 순환이자 `lib/roadmap` 담당)
- 브랜치: `feat/T-040-roadmap-limits`
- 선행: T-028 (merge 됨)

## 목표 (한두 문장)
학생 한 명이 로드맵을 20개까지, 로드맵 하나에 항목을 200개까지 저장한다. 상한 안에서는 항목이 빠진 채 읽히는 일이 없다.

## 배경
- 상한이 없으면 무료 DB를 한 사람이 채울 수 있다 (DECISIONS 2026-11-29 용량 행 ③).
- Supabase API는 한 번에 돌려주는 줄 수에 상한이 있다 (기본 1,000줄). 20개 × 200개 = 4,000줄이라 **상한만 두면 목록을 읽을 때 여전히 잘릴 수 있다.** 그래서 나눠 읽기를 같이 넣는다.

## 해야 할 일
1. `lib/roadmap/limits.ts` (새): `MAX_ROADMAPS = 20`, `MAX_ROADMAP_ITEMS = 200`, 순수 함수 하나.
   - `exceedsLimit({ exists, roadmapCount, previousItemCount, nextItemCount }): boolean`
   - 새 로드맵인데 이미 20개면 `true`. 이미 있는 로드맵을 고치는 것은 개수와 상관없이 된다.
   - 항목이 200개를 넘고 **전보다 늘었으면** `true`. 이미 200개를 넘긴 옛 로드맵은 그대로 저장하거나 줄일 수 있어야 한다.
2. `lib/roadmap/repository.ts`: 오류 코드 `limit` 을 더한다. 기본 문구 "로드맵은 20개까지, 로드맵 하나에 항목은 200개까지 저장할 수 있어요." 숫자는 `limits.ts` 값을 쓴다.
3. 저장소 세 곳(`localRepository`·`memoryRepository`·`supabaseRepository`)의 `saveRoadmap` 이 쓰기 전에 검사하고 `limit` 을 던진다. Supabase는 **아무 줄도 쓰기 전에** 검사한다.
4. `app/api/me/_shared.ts` 의 상태 코드 `limit: 409`, `lib/db/apiRepository.ts` 가 받는 코드 목록에 `limit`.
5. `lib/db/supabaseRepository.ts`: 항목·계획을 읽을 때 1,000줄씩 나눠 끝까지 읽는다. 쪽 사이에 줄이 겹치거나 빠지지 않게 순서를 `id` 까지 정한다. 읽은 뒤 항목 순서는 지금처럼 `position` 이다.
6. 읽기에는 상한을 걸지 않는다. **스키마(`roadmapSchema`)에 상한을 넣지 않는다** (이미 저장한 로드맵이 버려질 수 있음).

## 건드릴 파일
- `lib/roadmap/limits.ts`(새)·`repository.ts`·`localRepository.ts`·`index.ts`
- `lib/db/memoryRepository.ts`·`supabaseRepository.ts`·`apiRepository.ts`, `app/api/me/_shared.ts`
- `tests/roadmap/**`, `tests/db/**`

## 건드리면 안 되는 파일
- `data/rules/**`, `supabase/**`, `package.json`, `next.config.*`, `tsconfig.json`, 화면 파일
- 화면은 이미 `RoadmapStorageError` 의 문구를 보여 준다. 문구가 안 보이는 화면을 찾으면 고치지 말고 보고한다.

## 필요한 데이터
- 없음

## 완료 조건
- [ ] 테스트: 로드맵 19개 → 새로 저장 됨, 20개 → 새로 저장 `limit`, 20개일 때 기존 것 고치기 됨
- [ ] 테스트: 항목 200개 됨, 201개 `limit`, 250개짜리 옛 로드맵을 249개·250개로 저장 됨, 251개 `limit`
- [ ] 테스트: 거절되면 저장된 값이 그대로다 (세 저장소 모두)
- [ ] 테스트: 항목이 1,000개·1,001개일 때 목록이 모두 읽힌다 (가짜 클라이언트가 한 번에 1,000줄만 주게)
- [ ] API가 409와 `code: "limit"` 을 주고, `apiRepository` 가 같은 오류로 되돌린다
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 상한 숫자를 여러 곳에 적기, 요청 범위 밖 리팩터링, 패키지 추가
- DB 트리거 만들기. 브라우저에서 DB를 직접 부르면 이 상한을 피할 수 있다. 막으려면 `supabase/` 변경이라 T-038 2부 마이그레이션 때 함께 정한다.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록 / 완료 조건 체크 결과 / 막힌 점·사람이 결정해야 할 점
