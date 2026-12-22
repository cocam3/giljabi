# 작업지시서 T-042: 개발 서버의 가짜 학교 데이터 읽기를 하나로

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-21 작성. 결정: 임솔 2026-12-20 (PENDING P-05 A, `docs/DECISIONS.md` 같은 날 행).

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 담당)
- 확인: 2junewoo (리뷰 순환이자 `app/(plan)`·`app/tracks` 담당), kyu0lee (`lib/data` 담당)
- 브랜치: `feat/T-042-dev-rules-fallback`
- 선행: T-029 3부 (#93, merge 됨)

## 목표 (한두 문장)
`data/rules/` 를 읽지 못할 때 개발 서버에서만 `tests/fixtures/rules` 의 가짜 데이터로 대신 읽는 함수를 `lib/data` 에 하나 두고, 모든 화면이 그것을 쓴다. 배포에서는 지금처럼 "학교 데이터 없음"이 나온다.

## 배경
- 지금은 같은 일을 세 곳이 따로 한다: `lib/ai/find/devFallback.ts`, `app/roadmaps/loadRoadmapRules.ts`, `lib/db/demo/loadDevRules.ts`. 켜지는 조건도 조금씩 다르다.
- 수립 목록·편집 화면과 트랙 상세는 대신 읽기가 없어서, 개발 서버에서 화면을 끝까지 볼 수 없다.

## 해야 할 일
1. `lib/data/devRules.ts` (새, 서버 전용)
   - `isDevRulesFallbackAllowed(): boolean`
   - `loadRulesWithDevFallback(): Promise<{ data: RuleData; isFake: boolean }>`: 먼저 `loadRules()` 를 읽는다. `RulesValidationError` 이고 허용된 환경일 때만 가짜 데이터를 읽어 `isFake: true` 로 돌려준다. 그 밖의 오류는 그대로 던진다.
   - 안내 문구 상수 "개발용 가짜 학교 데이터로 보여 주고 있어요"
2. **켜지는 조건은 세 가지를 모두 만족할 때다**: `NODE_ENV === "development"`, `VERCEL` 이 아님, **Supabase가 설정되지 않음**. 마지막은 실제 DB에 가짜 과목이 저장되는 것을 막는다. `lib/db/mode.ts` 의 `getBackendMode() === "dev"` 와 같은 조건이니 그것을 쓴다.
3. 가짜 데이터 경로를 읽는 코드는 `process.env.NODE_ENV === "development"` 조건 **안에** 둔다. 배포 빌드에 가짜 CSV가 딸려 가지 않게 하려는 것이다 (`lib/db/publicMemory.ts` 의 주석 참고).
4. 쓰는 곳을 바꾼다
   - `app/(plan)/loadPlanRules.ts`: 성공 결과에 `isFake` 를 더한다. `ok: false` 일 때의 로그와 화면은 그대로 둔다.
   - 수립 목록·편집·트랙 상세 페이지: `isFake` 면 화면 위쪽에 안내 문구를 `role="note"` 로 보여 준다.
   - `app/roadmaps/loadRoadmapRules.ts`: 공용 함수로 바꾸고 안내는 지금처럼 보여 준다. 남길 것이 없으면 파일을 지우고 `loadPlanRules` 를 바로 쓴다.
   - `lib/ai/find/devFallback.ts` 의 `loadFindRules`, `lib/db/demo/loadDevRules.ts`: 공용 함수를 부르게 하거나 없앤다. 가짜 **AI** 응답의 조건 `isDevFallbackAllowed` 와 `devAiNotice` 는 바꾸지 않는다.

## 건드릴 파일
- `lib/data/devRules.ts`(새)·`index.ts`
- `app/(plan)/loadPlanRules.ts`, `app/(plan)/plan/page.tsx`, `app/(plan)/plan/[roadmapId]/page.tsx`, `app/tracks/[trackId]/page.tsx`, `app/roadmaps/**`
- `lib/ai/find/devFallback.ts`, `app/api/find/route.ts`, `lib/db/demo/loadDevRules.ts`, `lib/db/memoryRepository.ts`, `lib/db/publicMemory.ts`
- `tests/data/**`, `tests/ai/devFallback.test.ts`, `tests/db/demo/dev.test.ts`, `tests/db/publicRoadmaps.test.ts`

## 건드리면 안 되는 파일
- `data/rules/**`, `tests/fixtures/rules/**`, `supabase/**`, `lib/data/loadRules.ts`·`schemas.ts`·`parseCsv.ts`, `scripts/**`, `package.json`, `next.config.*`, `tsconfig.json`

## 필요한 데이터
- 없음. 가짜 데이터는 이미 `tests/fixtures/rules` 에 있다.

## 완료 조건
- [ ] 테스트: 실제 데이터가 읽히면 그것을 쓰고 `isFake: false` / 검증 오류면 개발 서버에서만 가짜 데이터 / 검증 오류가 아닌 오류는 그대로 던짐
- [ ] 테스트: `production`, `test`, `VERCEL` 있음, Supabase 설정됨 — 네 경우 모두 가짜 데이터를 읽지 않는다
- [ ] 개발 서버(Supabase 키 없음)에서 수립 목록·편집·트랙 상세·찾다·둘러보기가 가짜 데이터로 열리고 안내 문구가 보인다. 안내는 화면마다 한 번만 나온다
- [ ] `npm run build` 뒤 `npm start` 로 열면 "학교 데이터 없음"이 나오고 가짜 트랙 이름이 어디에도 없다
- [ ] 저장소에서 `tests/fixtures/rules` 를 부르는 앱 코드(`app`·`lib`)가 `lib/data/devRules.ts` 한 곳뿐이다
- [ ] 기존 테스트를 지우거나 약하게 하지 않는다. 함수 이름이 바뀌면 같은 내용을 새 이름으로 검사한다
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음

## 하지 말 것
- 가짜 데이터를 배포에서 켜는 환경변수나 스위치, 요청 범위 밖 리팩터링, 패키지 추가

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록 / 완료 조건 체크 결과 / 막힌 점·사람이 결정해야 할 점
