# 작업지시서 T-022: 기본 정보 화면 (S01 `/me`)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo
- 리뷰: kyu0lee (리뷰 순환)
- 브랜치: `feat/T-022-profile` (지시서 브랜치 `docs/T-022-task` 위. 그 아래는 T-006 1부 `feat/T-006-plan-list`)
- 선행 작업: T-004 (merge 됨), T-006 1부 (`useRoadmapRepository`, PR #31)
- 마감: 12/14 수립 마감 안. 데이터 없이 할 수 있어 T-006 2부보다 먼저 한다.

## 목표 (한두 문장)
학생이 로그인 없이 입학년도·주간/야간·지금 학년과 학기를 입력해 이 기기에 저장하고, 사용성 테스트 뒤에는 이 기기에 저장된 자기 정보를 한 번에 지울 수 있다.
로드맵 편집 화면(T-006 2부)은 여기서 저장한 학년·학기로 칸마다 "지난 학기 / 이번 학기 / 앞으로"를 정한다.

## 배경
- `docs/SCREENS.md` 6장 S01, 2장 확정 16(트랙은 기본 정보에서 받지 않고 로드맵마다 정함), 7장 저장, 8장 사용 기록.
- 데이터 형식과 저장소는 T-004 그대로 쓴다.
  - `Profile` = `lib/roadmap/schema.ts` 의 `profileSchema`: `admissionYear`(4자리 정수), `dayNight`(`"주간" | "야간"`), `currentYear`(1~4), `currentSemester`(1·2)
  - 저장소: `getProfile()`·`saveProfile(profile)`·`listRoadmaps()`·`clearAll()`·`getLoadReport()`
  - `saveProfile` 은 형식이 틀리면 `RoadmapStorageError("invalid")` 를 던진다.
- 저장소는 `components/roadmap/useRoadmapRepository.ts`(T-006 1부)로 얻는다. 처음 렌더링에는 `null` 이고 브라우저에서 만들어진 뒤 값이 들어온다. 새로 만들지 않는다.
- **로그인 버튼(T-028, 임솔)과 사용 기록 동의 스위치(T-033, kyu0lee)는 2단계에 각 담당이 붙인다.** 이번에는 붙일 자리만 둔다.
- **이 Next.js는 16 버전이고 `cacheComponents` 가 켜져 있다.** 코드를 쓰기 전에 `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md` 를 읽는다. 이 화면은 학교 데이터(`data/rules`)를 읽지 않는다.

## 해야 할 일
1. **입력 검사 순수 함수** — `lib/roadmap/profileForm.ts` (새)
   - `parseProfileForm(input, thisYear)`
     - `input`: `{ admissionYear: string; dayNight: string; currentYear: string; currentSemester: string }` (폼 값 그대로, 문자열)
     - 돌려주는 값: `{ ok: true; profile: Profile } | { ok: false; errors: Partial<Record<"admissionYear" | "dayNight" | "currentYear" | "currentSemester", string>> }`
     - 문구는 화면에 그대로 띄울 한국어 (예: "입학년도를 4자리 숫자로 입력해 주세요")
   - 검사
     - 입학년도: 앞뒤 공백을 지우고 숫자 4자리만. 2000 이상, `thisYear` 이하. 2000은 오타를 거르는 값이고 학교 규정이 아니다. 코드 주석에도 그렇게 적는다.
     - 주간·야간: 둘 중 하나를 골라야 한다.
     - 지금 학년: 1~4 중 하나. 지금 학기: 1·2 중 하나.
     - 마지막에 `profileSchema.safeParse` 로 한 번 더 확인한다.
   - `profileToForm(profile)` → 위 `input` 모양. `profile` 이 `null` 이면 모두 빈 문자열.
   - 입학년도와 지금 학년이 서로 맞는지(예: 2026 입학인데 4학년)는 검사하지 않는다. 휴학·편입이 있어 학교 규정 없이 정할 수 없다.
   - `lib/roadmap/index.ts` 에 export 를 더한다.
2. **S01 페이지** — `app/me/page.tsx` (새, 서버 컴포넌트)
   - `metadata` 제목 "기본 정보 — 길잡이"
   - 맨 위 [← 홈으로] 링크, 제목 "기본 정보", 한 줄 설명 "입학년도와 지금 학기를 알려 주면 로드맵에서 지난 학기와 이번 학기를 나눠 보여 줘요."
   - 아래 `ProfileForm` 과 `ClearDataSection` 을 그린다.
3. **기본 정보 폼** — `app/me/ProfileForm.tsx` (새, 클라이언트)
   - 저장소가 `null` 인 동안은 "불러오는 중…"
   - 불러오기 보고: `recovered` 면 "저장된 정보 일부를 읽지 못했어요", `storageUnavailable` 이면 "이 브라우저에서는 저장되지 않아요. 창을 닫으면 사라져요"를 폼 위에 작게.
   - 입력
     - 입학년도: `<input inputMode="numeric" maxLength={4}>`. `type="number"` 는 쓰지 않는다 (휠·화살표로 값이 바뀜).
     - 주간·야간: 라디오 두 개
     - 지금 학년: 라디오 1~4학년, 지금 학기: 라디오 1학기·2학기
     - 라디오 묶음은 `<fieldset>` + `<legend>` 로 이름을 붙인다.
   - 저장한 값이 있으면 그 값으로 채운다 (`profileToForm`).
   - [저장] 버튼 → `parseProfileForm(값, new Date().getFullYear())`
     - 실패하면 칸마다 아래에 문구, 첫 오류 칸으로 포커스
     - 성공하면 `saveProfile` → "이 기기에 저장했어요". `RoadmapStorageError` 면 그 `message` 를 띄운다.
   - 저장에 성공했고 로드맵이 0개면 "다음: [새 로드맵 만들기]" 링크(`/plan`)를 보여 준다.
   - 학번·이름·연락처·트랙 입력란을 만들지 않는다. 폼 아래 작게 "학번·이름·연락처는 받지 않아요."
4. **계정·사용 기록 자리** — `app/me/page.tsx` 안 섹션
   - "계정" 제목 아래 "지금은 로그인 없이 이 기기(브라우저)에만 저장돼요." 한 줄. 버튼은 만들지 않는다.
   - 사용 기록 동의는 화면에 아무것도 넣지 않는다. 코드에 `{/* T-033: 사용 기록 동의 스위치 자리 */}` 주석만 둔다. 로그인 자리도 `{/* T-028: 로그인·로그아웃·이 기기 로드맵 올리기 자리 */}`.
5. **이 기기 정보 모두 지우기** — `app/me/ClearDataSection.tsx` (새, 클라이언트)
   - 버튼 [이 기기에 저장된 내 정보 모두 지우기]
   - 누르면 섹션 안에 확인 문구를 펼친다 (브라우저 `confirm` 금지)
     - "기본 정보와 로드맵 N개, 비학점 체크가 모두 지워져요. 되돌릴 수 없어요." (N = `listRoadmaps()` 개수를 누른 그때 셈)
     - [모두 지우기] [취소]
   - [모두 지우기] → `clearAll()` → "이 기기의 정보를 모두 지웠어요". 폼이 빈 상태로 돌아가야 한다.
     - 두 컴포넌트가 같은 화면에 있으므로, 지운 뒤 폼을 비우는 방법은 Codex가 정한다 (예: 페이지 안 클라이언트 부모가 `key` 를 바꿈). 새 전역 상태 라이브러리는 쓰지 않는다.
   - 로그인 중 [내 계정 데이터 모두 지우기]는 T-028 몫이라 만들지 않는다.
6. **홈에서 들어오는 길** — `app/page.tsx`
   - 세 버튼 아래에 작은 링크 하나 "기본 정보 (입학년도·지금 학기)" → `/me`. 다른 곳은 바꾸지 않는다 (홈 전체는 T-021에서 다시 만든다).

## 테스트 — `tests/roadmap/profileForm.test.ts` (새)
- `parseProfileForm` (`thisYear = 2026` 고정)
  - 정상: `"2024"`, `"주간"`, `"2"`, `"1"` → `{ admissionYear: 2024, dayNight: "주간", currentYear: 2, currentSemester: 1 }`
  - 앞뒤 공백 `" 2024 "` 허용
  - 입학년도 오류: 빈 값, `"24"`, `"20245"`, `"２０２４"`(전각), `"2024.5"`, `"1999"`, `"2027"`
  - 경계: `"2000"`·`"2026"` 통과
  - 주간·야간 빈 값·`"오후"` 오류
  - 학년 `"0"`·`"5"`·빈 값 오류, 학기 `"3"`·빈 값 오류
  - 여러 칸이 틀리면 `errors` 에 모두 담긴다
  - 결과 `profile` 은 `profileSchema.safeParse` 를 통과한다
- `profileToForm`: `null` → 모두 빈 문자열, 값 → 문자열로, 다시 `parseProfileForm` 하면 원래 값
- 컴포넌트 테스트 도구는 없고 추가하지 않는다. 화면은 아래 '수동 확인'으로 본다.

## 수동 확인 (PR에 스크린샷)
- PC 폭: 빈 상태 → 입력·저장 → 새로고침해도 값이 남음
- 375px 폭: 가로 스크롤 없음, 라디오를 손가락으로 누르기 쉬운 크기
- 틀린 입학년도로 저장 → 칸 아래 문구
- 모두 지우기: 확인 문구에 로드맵 개수 → 지운 뒤 폼이 비고 `/plan` 목록도 빔

## 건드릴 파일
- `lib/roadmap/profileForm.ts`(새), `lib/roadmap/index.ts`(export 추가)
- `app/me/page.tsx`·`ProfileForm.tsx`·`ClearDataSection.tsx`(새). 클라이언트 부모가 필요하면 `app/me/` 안에 하나 더 만들어도 된다.
- `app/page.tsx`(링크 하나)
- `tests/roadmap/profileForm.test.ts`(새)

## 건드리면 안 되는 파일
- `data/rules/**` (기획 담당 관리)
- `lib/data/**`, `lib/rules/**` (import 도 하지 않는다)
- `lib/roadmap/schema.ts`·`repository.ts`·`localRepository.ts`·`ops.ts`·`terms.ts`·`view.ts` (import만. 고쳐야 하면 멈추고 알린다)
- `components/roadmap/**` (T-006. `useRoadmapRepository` import만)
- `app/(find)/**`, `app/(guard)/**`, `app/(plan)/**`, `app/api/**`, `app/layout.tsx`, `app/globals.css`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json`, `vitest.config.mts`, `eslint.config.*`
- `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**`, `supabase/**`, `tests/fixtures/**`

## 필요한 데이터
- 없음. 학교 데이터를 읽지 않는다.

## 완료 조건
- [ ] `/me` 에서 기본 정보를 입력·저장하고 새로고침해도 남는다
- [ ] 틀린 값은 저장되지 않고 칸 아래 문구가 뜬다
- [ ] [모두 지우기]가 브라우저 대화상자 없이 동작하고, 지운 뒤 폼과 `/plan` 목록이 빈다
- [ ] 375px 폭에서 가로 스크롤이 없다
- [ ] `tests/roadmap/profileForm.test.ts` 위 경우 모두
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과
- [ ] AGENTS.md 4장 절대 규칙 위반 없음 (특히 4-3: 학번·이름·연락처를 받지 않음, 서버로 보내지 않음)

## 하지 말 것
- 학교 규정(입학년도별 요건, 학년·학기 제한 등) 지어내기
- 로그인 버튼·사용 기록 스위치 만들기 (T-028·T-033)
- 패키지 추가, 요청 범위 밖 리팩터링
- 브라우저 `alert`·`confirm`·`prompt`

## 사람이 확인할 점 (리뷰 때)
1. **입학년도 하한 2000.** 오타를 거르는 값일 뿐이다. 더 오래된 학번 학생이 쓸 수 있어야 하면 낮춘다.
2. **4학년을 넘긴 학생(초과 학기).** `profileSchema` 가 학년 1~4만 받는다. 4학년 2학기를 고르게 할지, 스키마를 넓힐지(T-026 DB와 같이)는 팀이 정한다.
3. (임솔) T-028 로그인 자리와 (kyu0lee) T-033 동의 스위치 자리가 붙이기 좋은지.

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과
- 막힌 점·사람이 결정해야 할 점
