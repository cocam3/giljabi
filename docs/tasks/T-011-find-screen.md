# 작업지시서 T-011: 찾다 화면 — 직무·공고 입력 → 추천 트랙과 근거 (S10·S11)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-02 작성 (임솔 시험 기간, Claude가 ROADMAP 순서대로 진행). 화면 문구·흐름에서 임솔 확인이 필요한 점은 맨 아래 '사람이 확인할 점'에 모았다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo (리뷰 순환 임솔 → 2junewoo)
- 브랜치: `feat/T-011-find-screen`
- 선행: T-009 1부(`POST /api/find`, `findResponseSchema`). T-009 1부가 merge되기 전이면 그 브랜치 위에 쌓는다.

## 목표 (한두 문장)
학생이 `/find` 에서 희망 직무를 적거나 채용공고를 붙여 넣으면, 추천 트랙 최대 3개와 근거(공고 인용 + 데이터의 역량), 관련 과목, 출처를 본다.
Gemini 키·학교 데이터가 없어도 **개발 서버에서는** 가짜 AI·가짜 데이터로 화면을 끝까지 확인할 수 있다 (배포에서는 켜지지 않음).

## 배경
- `docs/SCREENS.md` S10·S11, 1-2 차별점 1(채용공고 기반), 1-3(쉬운 말, 375px), 8장(사용 기록에 입력 내용 넣지 않음).
- T-009 1부가 API·검증·가드레일을 만든다. 이 작업은 **화면**과 **개발용 대체 경로** 두 가지다.
- 2026-12-02 임솔 요청: 실제 설정 없이 화면·기능을 확인할 수 있게 한다 (T-036과 같은 원칙: 환경변수로만 판정, 배포에서는 꺼짐).
- 이 Next.js는 16 버전, `cacheComponents` 켜짐. 코드 전에 `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`, `06-fetching-data.md` 를 읽는다.

## 해야 할 일

### 1. 개발용 대체 경로 (서버) — `lib/ai/find/devFallback.ts`
판정 함수 하나: `isDevFallbackAllowed() = process.env.NODE_ENV === "development" && !process.env.VERCEL` (T-036 `getBackendMode` 와 같은 조건. `lib/db/mode.ts` 가 merge돼 있으면 그걸 쓰지 말고 이 조건만 따로 둔다 — AI와 로그인은 따로 켜질 수 있어야 함)
- **가짜 학교 데이터**: 개발 서버에서 `data/rules` 를 읽지 못하면(`RulesValidationError`) `loadRules("tests/fixtures/rules", { fileSuffix: ".fake.csv" })` 로 읽는다. 이때 응답 `notices` 맨 앞에 "개발용 가짜 학교 데이터로 보여 주고 있어요"를 넣는다. 배포·테스트 환경에서는 지금처럼 오류(503).
- **가짜 AI**: 개발 서버에서 `GEMINI_API_KEY` 가 없으면 `lib/ai/find/devClient.ts` 의 가짜 함수가 `generateStructured` 대신 응답한다.
  - 같은 모양(`{ json, usage, stopReason }`)을 돌려준다. AI 회사 SDK를 import하지 않는다.
  - 고르는 규칙(결정적): 후보 트랙 앞에서 2개, 각 트랙의 첫 과목·첫 역량 번호, `quote` 는 직무 입력(없으면 공고 첫 문장)을 그대로.
  - 그 결과도 **T-009의 zod 검증·대조를 그대로 통과**해야 한다 (가드레일을 건너뛰지 않는다).
  - 응답 `notices` 에 "개발용 가짜 추천이에요. 실제 AI 결과가 아니에요"를 넣는다.
- 배포(`NODE_ENV=production`)에서는 두 경로 모두 실행될 수 없다. 테스트로 확인한다.
- `app/api/find/route.ts` 는 이 두 함수를 쓰도록 최소한만 고친다.

### 2. S10 입력 화면 — `app/(find)/find/page.tsx` + `components/find/FindForm.tsx`
- 탭 2개: [직무로 찾기] [채용공고로 찾기]. 키보드로 탭 전환 (`role="tablist"`).
  - 직무 탭: 직무 이름 한 줄 + 관심 분야(선택, 최대 개수는 T-009 `findRequestSchema` 를 따름)
  - 공고 탭: 공고 붙여 넣기 큰 입력칸 + 글자 수 "1,234 / 5,000자". 5,000자 넘으면 "앞부분 5,000자만 분석해요" 안내 (잘라서 보내지 말고 서버 규칙에 맡긴다)
- 입력칸 바로 위 안내 (항상 보임): "이름·학번·연락처는 넣지 마세요. 개인정보로 보이는 부분은 가리고 분석해요. 입력한 공고·직무는 저장하지 않아요."
- 고용24 진로적성검사 안내 한 줄: "고용24 진로적성검사에서 나온 직무가 있으면 직무 탭에 적어 보세요." (연동 없음)
- [추천 받기] → `POST /api/find`. 누르는 동안 버튼 막고 "분석하는 중…". 응답은 `findResponseSchema` 로 **클라이언트에서도 한 번 더 검증**한다 (스키마는 T-009 파일 import).
- 오류: 400/413은 서버 안내 문구 그대로, 503은 "AI 기능이 아직 준비되지 않았어요" 또는 서버 문구, 네트워크 오류는 "연결이 끊겼어요. 다시 시도해 주세요". 입력한 내용은 지우지 않는다.

### 3. S11 추천 결과 — `components/find/FindResult.tsx`, `components/find/TrackRecommendation.tsx`
- **경로**: 결과는 같은 `/find` 화면에서 입력칸 아래(휴대폰은 입력칸 대신)에 보여 준다. `/find/result` 를 따로 만들지 않는다. (공고 원문을 다른 주소·저장소로 넘기지 않기 위해. '사람이 확인할 점' 1)
- `notices` 를 맨 위에 작은 안내로.
- 추천 카드마다: 트랙 이름·단과대, 맞는 정도("높음"·"보통"), 근거 문장(`reasons[].text`), 관련 과목 목록(과목명·이수구분 풀어 쓰기·학점·권장 학년·학기), 출처 링크(새 탭, `rel="noopener noreferrer"`)와 기준일.
- 공고에서 찾은 역량(`extracted`)은 "공고에서 찾은 역량" 칩 목록으로. 인용은 펼쳐 보기.
- 추천 0개: `notices` 문구 + [다시 입력하기].
- 카드 버튼 자리: [이 트랙으로 로드맵 만들기](T-012가 채움, 지금은 비활성 + "준비 중"), 2개 이상 골라 [비교하기](T-032, 지금은 만들지 않음).
- **모든 AI·서버 문자열은 텍스트로만** 렌더링한다. `dangerouslySetInnerHTML`·`innerHTML` 금지. 출처 URL은 `https:` 로 시작할 때만 링크로, 아니면 글자로.

### 4. 판단 로직은 순수 함수로 — `lib/ai/find/view.ts`
- 이수구분 풀어 쓰기(`전기` → "전공기초" 등, 모르는 값은 그대로), 학기 표시("2학년 1학기"), 글자 수 표시, 출처 URL 링크 여부, 오류 응답 → 화면 문구.
- 테스트 `tests/ai/findView.test.ts`.

### 5. 테스트
- `tests/ai/findView.test.ts`: 4번 함수 전부 (경계: 5,000자/5,001자 표시, `javascript:` URL은 링크 아님, 모르는 이수구분)
- `tests/ai/devFallback.test.ts`
  - `development` + 키 없음 → 가짜 AI 응답이 T-009 검증·대조를 통과하고 `notices` 에 가짜 안내가 있다
  - `development` + `data/rules` 없음 → fixtures로 추천이 나오고 안내가 있다
  - `production` / `test` / `VERCEL=1` → 가짜 경로가 안 켜지고 기존 503
  - 가짜 AI가 고른 트랙·과목 이름이 전부 fixtures 데이터에 있다
- 컴포넌트 테스트 도구는 없고 추가하지 않는다. 화면은 수동 확인.

### 6. 수동 확인 (PR에 스크린샷)
키 없이 `npm run dev` → `/find`
- PC 폭·375px 폭: 직무 탭 입력 → 가짜 추천 2개 카드, 근거·과목·출처가 보임, 가로 스크롤 없음
- 공고 탭: 5,001자 붙여 넣기 → 안내
- 키보드만으로 탭 전환·입력·제출

## 건드릴 파일
- `lib/ai/find/devFallback.ts`(새), `lib/ai/find/devClient.ts`(새), `lib/ai/find/view.ts`(새)
- `app/api/find/route.ts` (1번 연결만)
- `app/(find)/find/page.tsx`, `components/find/FindForm.tsx`·`FindResult.tsx`·`TrackRecommendation.tsx`(새)
- `tests/ai/findView.test.ts`(새), `tests/ai/devFallback.test.ts`(새)

파일이 5개보다 많지만 한 화면과 그 화면을 띄우기 위한 개발 경로라 한 PR로 한다.

## 건드리면 안 되는 파일
- `data/rules/**`, `tests/fixtures/**` (읽기만)
- `lib/data/**` (kyu0lee, import만), `lib/roadmap/**`, `lib/rules/**`, `lib/db/**`
- `lib/ai/client.ts` (T-009. 가짜 AI는 별도 파일), T-009의 스키마·가드레일 파일 (import만. 고쳐야 하면 멈추고 알림)
- `app/(plan)/**`, `app/(guard)/**`, `app/page.tsx`, `app/layout.tsx`
- `package.json`, `package-lock.json`, 설정 파일, `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`, `supabase/**`

## 필요한 데이터
- 실제 화면 확인: `data/rules/` 의 `tracks.csv`·`courses.csv`·`competencies.csv` (kyu0lee). 없으면 개발 서버에서만 fixtures로 대신한다.
- 화면 문구는 위에 적은 것만 쓴다. 학교 규정·과목을 화면에 예시로 넣지 않는다.

## 완료 조건
- [ ] 키·학교 데이터 없이 개발 서버에서 `/find` 직무 입력 → 가짜 추천 카드가 보인다 (안내 문구 포함)
- [ ] `next build` 후 `next start` 에서는 같은 입력이 503 안내로 끝난다 (가짜 경로 안 켜짐)
- [ ] 5번 테스트 전부, `dangerouslySetInnerHTML` 이 코드에 없다 (검색으로 확인)
- [ ] 375px 폭에서 가로 스크롤 없음, 키보드로 모든 조작
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (특히 4-2: 입력 원문 로그 금지, 키는 서버에서만)

## 하지 말 것
- 입력한 공고·직무를 localStorage·쿠키·URL·서버 로그에 남기기
- 가짜 AI·가짜 데이터를 배포에서 켜는 길 만들기, 가드레일 건너뛰기
- 로드맵 만들기 연결(T-012), 비교 화면(T-032), 사용 기록(T-033)
- 패키지 추가, 범위 밖 리팩터링

## 사람이 확인할 점 (리뷰 때)
1. (임솔) **S11을 별도 주소(`/find/result`) 대신 같은 화면에 보여 주는 것.** SCREENS는 `/find/result` 로 적었지만, 공고 원문을 다른 주소로 넘기려면 URL이나 저장소에 남겨야 해서 같은 화면으로 바꿨다 (Claude 판단). 다르게 하려면 결과(원문 제외)만 sessionStorage로 넘기는 방법이 있다.
2. (임솔) 안내 문구 3개(개인정보·저장 안 함·고용24)의 표현.
3. (팀) 개발 서버에서 학교 데이터가 없을 때 `tests/fixtures/rules` 를 쓰는 방식을 다른 화면(`app/(plan)` 등)도 쓸지. 쓰면 `lib/data` 에 공용 함수로 두는 게 맞다 (kyu0lee 담당) → `docs/PENDING.md` P-05.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (테스트 개수, 네 명령의 마지막 출력 줄)
- 막힌 점·사람이 결정해야 할 점
