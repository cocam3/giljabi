# 작업지시서 T-036: 키 없이 개발하기 — 개발용 가짜 로그인 + 메모리 저장소

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-02 임솔 요청: 실제 Supabase·구글 설정 없이도 로그인 화면·기능을 확인할 수 있게 한다. 실제 키가 들어오면 **코드 수정 없이** 실제 로그인으로 바뀐다.

## 담당
- 지시서 작성: Claude
- 구현: Codex
- 확인: 2junewoo (리뷰 순환 임솔 → 2junewoo)
- 브랜치: PR 2개
  - `feat/T-036-dev-auth`: 1부 (모드 판정 + 개발용 가짜 로그인)
  - `feat/T-036-memory-store`: 2부 (메모리 저장소 + 서버 저장소 선택 함수). 1부 위에 쌓는다.
- 선행: T-004(#24), T-026(#25·#26) merge 완료

## 목표 (한두 문장)
`npm run dev` 를 Supabase 키 없이 실행해도 테스트 학생·테스트 관리자로 "로그인한 상태"를 만들고, 그 학생의 로드맵을 서버 메모리에 저장·조회할 수 있다.
배포(Vercel)나 `npm run build && npm start` 에서는 가짜 로그인이 **절대** 켜지지 않는다.

## 배경
- T-028(로그인·서버 저장)·T-029(공개 로드맵)·T-034(관리자) 화면은 로그인 상태가 있어야 만들고 확인할 수 있다. 임솔이 Supabase·구글 설정을 하기 전에도 이 화면들을 진행하려고 한다.
- 로그인하지 않은 학생의 로드맵은 지금처럼 이 기기(localStorage)에 둔다. 이 작업은 **로그인한 학생 쪽 경로**만 가짜로 채운다.

## 핵심 설계: 모드는 환경변수로만 정한다

`lib/db/mode.ts` 의 `getBackendMode(): "supabase" | "dev" | "none"`

| 조건 (위에서부터 먼저 맞는 것) | 모드 |
|---|---|
| `getSupabaseEnv()` 가 값을 돌려줌 (URL·anon 키 둘 다 있음) | `supabase` (지금 동작 그대로) |
| `process.env.NODE_ENV === "development"` 이고 `process.env.VERCEL` 이 비어 있음 | `dev` |
| 그 밖 (production 빌드, 테스트, Vercel) | `none` (지금처럼 503) |

- 켜고 끄는 별도 환경변수를 만들지 않는다. 실제 키를 `.env.local` 에 넣으면 자동으로 `supabase` 가 된다.
- `getSupabaseEnv()` 가 형식 오류로 throw 하면 그대로 throw 한다 (가짜로 떨어지지 않는다).
- 테스트는 `vi.stubEnv` 로 `NODE_ENV`·`VERCEL`·Supabase 변수를 바꿔 세 모드를 모두 확인한다.

---

## 1부 — 개발용 가짜 로그인 (`feat/T-036-dev-auth`)

### 1. 테스트 사용자 — `lib/db/devAuth.ts`
- 고정 사용자 2명. 실제 사람 정보가 아니다.
  - 학생: `00000000-0000-4000-8000-000000000001`
  - 관리자: `00000000-0000-4000-8000-000000000002`
- 쿠키 이름 `giljabi_dev_user`, 값은 `student` 또는 `admin` 만 인정한다. 다른 값은 로그인 안 한 것으로 본다.
- 쿠키 옵션: `httpOnly`, `sameSite: "lax"`, `path: "/"`, 만료 7일. (개발 서버는 http라 `secure` 는 끈다)
- 이 쿠키는 `dev` 모드에서만 읽는다. `supabase`·`none` 모드에서는 쿠키가 있어도 무시한다.
- 이메일·이름을 만들지 않는다 (AGENTS.md 4-3).

### 2. 로그인 함수 분기 — `lib/db/auth.ts`
- `getCurrentUserId()`: `dev` → 쿠키에 맞는 고정 ID 또는 `null`. `supabase` → 지금 코드. `none` → `null`.
- `isCurrentUserAdmin()`: `dev` → 쿠키가 `admin` 일 때만 `true`. 나머지 지금 그대로.
- `safeNextPath` 는 그대로.

### 3. API Route
| 경로 | `dev` 모드 동작 | 다른 모드 |
|---|---|---|
| `GET /api/auth/login?next=…&as=student\|admin` | 쿠키를 심고 `safeNextPath(next)` 로 302. `as` 가 없거나 다른 값이면 `student` | 지금 그대로 |
| `GET /api/auth/callback` | `/` 로 302 (쓰지 않는 경로) | 지금 그대로 |
| `POST /api/auth/logout` | 쿠키를 지우고 `/` 로 303 | 지금 그대로 |
| `GET /api/auth/me` | `{ loggedIn, isAdmin, devMode: true }`, `no-store` | 지금 그대로 (`devMode` 필드 없음) |

- `dev` 모드 로그인 응답에도 `Cache-Control: no-store`.
- `proxy.ts` 는 고치지 않는다 (`dev`·`none` 에서는 지금처럼 바로 통과).

### 4. 안내 — `docs/SUPABASE.md`
맨 앞에 "0. 키 없이 개발하기" 절을 짧게 넣는다.
- `npm run dev` 후 `http://localhost:3000/api/auth/login` (학생) 또는 `?as=admin` (관리자)
- 확인: `/api/auth/me` 에 `devMode: true`
- 실제 키를 `.env.local` 에 넣으면 자동으로 실제 로그인이 된다. 배포에서는 가짜 로그인이 켜지지 않는다.

### 5. 테스트 — `tests/db/devAuth.test.ts`
- 모드 판정 표의 모든 줄 (특히 `development` + `VERCEL=1` → `none`, `production` → `none`, 키 있음 + `development` → `supabase`)
- `dev`: 로그인 → 쿠키 → `me` 가 `loggedIn: true`; `as=admin` → `isAdmin: true`; 로그아웃 → `loggedIn: false`
- `dev`: 쿠키 값이 `root` 같은 엉뚱한 값이면 로그인 안 한 것
- `dev`: `next=//evil.example` → `/` 로 보냄
- `none`(production): `giljabi_dev_user=admin` 쿠키가 있어도 `getCurrentUserId()` 가 `null`, `isCurrentUserAdmin()` 이 `false`, 로그인 경로는 503
- `supabase`: 가짜 쿠키가 있어도 Supabase 경로를 탄다 (기존 `tests/db/auth.test.ts` 의 가짜 Supabase 방식 재사용)
- 기존 `tests/db/auth.test.ts` 는 통과를 유지한다. 기대값을 약하게 고치지 않는다. 모드 분기 때문에 꼭 바꿔야 하면 보고에 이유를 적는다.

### 1부 건드릴 파일
- `lib/db/mode.ts` (새로), `lib/db/devAuth.ts` (새로), `lib/db/auth.ts`
- `app/api/auth/login/route.ts`, `app/api/auth/callback/route.ts`, `app/api/auth/logout/route.ts`, `app/api/auth/me/route.ts`
- `tests/db/devAuth.test.ts` (새로), 필요하면 `tests/db/auth.test.ts`
- `docs/SUPABASE.md` (0절 추가만)

### 1부 완료 조건
- [ ] Supabase 키 없이 `npm run dev` → `/api/auth/login` → `/api/auth/me` 가 `{"loggedIn":true,"isAdmin":false,"devMode":true}`
- [ ] `npm run build` 결과물로 `npm start` 하면 `/api/auth/login` 이 503 (가짜 로그인 안 켜짐)
- [ ] 5번 테스트 전부
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과

---

## 2부 — 메모리 저장소 (`feat/T-036-memory-store`)

### 6. 메모리 저장소 — `lib/db/memoryRepository.ts`
`createMemoryRepository(userId: string, options?: { store?: MemoryStore; now?: () => Date }): RoadmapRepository`
- T-004 `RoadmapRepository` 인터페이스(`lib/roadmap/repository.ts`)를 그대로 구현한다. 인터페이스는 고치지 않는다.
- 동작은 `createLocalRepository` 와 같게 한다: 저장 전 zod 검증(`invalid`), 처음 저장한 로드맵이 대표, 대표를 지우면 `updatedAt` 최신이 대표, 목록은 `updatedAt` 내림차순, 없는 로드맵을 대표로 정하면 로컬과 같은 오류.
- **다른 점 하나**: 로컬 저장소는 `isPublic` 을 항상 `false` 로 저장하지만, 메모리 저장소는 받은 값을 그대로 둔다 (서버 저장은 공개 설정이 있음, T-029).
- `MemoryStore` 는 사용자 ID → `StoredData` 의 Map. 기본 store는 `globalThis` 에 하나 두어 개발 서버의 파일 다시 읽기(HMR)에도 유지한다. 서버를 다시 켜면 사라진다고 주석에 적는다.
- 읽을 때와 쓸 때 `structuredClone` 으로 복사해, 바깥에서 받은 객체를 고쳐도 저장된 값이 바뀌지 않게 한다.
- 사용자끼리 섞이지 않는다 (학생 ID의 데이터가 관리자 ID에서 안 보임).

### 7. 서버 저장소 고르기 — `lib/db/repository.ts`
`getServerRoadmapRepository(userId: string): RoadmapRepository`
- `dev` → `createMemoryRepository(userId)`
- `supabase` → T-028에서 Supabase 구현을 붙일 자리. 지금은 `RoadmapStorageError("unavailable", "서버 저장은 아직 연결되지 않았어요")` 를 던진다. 주석에 "T-028에서 이 분기만 바꾼다"를 적는다.
- `none` → `RoadmapStorageError("unavailable")`
- 화면·API는 이 함수만 부르고, 어느 저장소인지 직접 고르지 않는다.

### 8. 테스트
- `tests/db/memoryRepository.test.ts`
  - 로컬 저장소와 **같은 시나리오**를 두 저장소에 함께 돌린다 (`describe.each` 로 `createLocalRepository` + 가짜 Storage, `createMemoryRepository` + 새 store). 대표 정하기·대표 지우기·정렬·검증 실패·비학점 체크·`clearAll`.
  - `isPublic: true` 저장 시 로컬은 `false`, 메모리는 `true`
  - 받은 객체를 고쳐도 저장값 불변 (복사 확인)
  - 두 사용자 분리
- `tests/db/repository.test.ts`: 모드별로 `getServerRoadmapRepository` 가 메모리 저장소 / `unavailable` 오류를 내는지

### 2부 건드릴 파일
- `lib/db/memoryRepository.ts` (새로), `lib/db/repository.ts` (새로)
- `tests/db/memoryRepository.test.ts` (새로), `tests/db/repository.test.ts` (새로)

### 2부 완료 조건
- [ ] 8번 테스트 전부
- [ ] `lib/roadmap/**` 를 고치지 않았다 (import만)
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` 통과

---

## 건드리면 안 되는 파일 (1부·2부 공통)
- `data/rules/**`, `supabase/**`
- `lib/roadmap/**`, `tests/roadmap/**` (2junewoo 담당, import만)
- `proxy.ts`, `lib/db/server.ts`, `lib/db/browser.ts`, `lib/db/env.ts`
- `package.json`, `package-lock.json`, `next.config.*`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.*`
- `AGENTS.md`, `CLAUDE.md`, `.github/**`, `docs/**` (단 `docs/SUPABASE.md` 0절 추가는 허용)

## 필요한 데이터
없음. 학교 규칙 데이터를 쓰지 않는다.

## 하지 말 것
- `NODE_ENV` 판정 없이 가짜 로그인을 켜는 길 만들기 (쿼리 문자열·헤더·다른 환경변수로 켜기 등)
- 가짜 사용자에 이메일·이름·학번 같은 값 넣기
- 메모리 저장소를 배포 환경에서 쓰는 분기 만들기
- 패키지 추가, 요청 범위 밖 리팩터링

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 완료 조건 체크 결과 (테스트 개수, 네 명령의 마지막 출력 줄)
- 막힌 점·사람이 결정해야 할 점
