# 다른 저장소·공식 안내와 비교 (2027-01-01)

> Claude가 작성했다. 코드를 고치기 전에 "남들은 어떻게 하나"를 보고, 위험 없이 가져올 것이 있는지 찾는 것이 목적이다.
> 결론부터: **구조는 공식 안내와 같았고, 마감 전에 가져올 것은 없었다.** 다른 점 두 가지는 아래에 이유와 함께 적는다.

## 1. 로그인 (Supabase 공식 Next.js 안내)

본 것: https://supabase.com/docs/guides/auth/server-side/nextjs , https://supabase.com/docs/guides/auth/server-side/creating-a-client

| 항목 | 공식 안내 | 길잡이 | 판단 |
|---|---|---|---|
| 세션 갱신 위치 | 프로젝트 맨 위 `proxy.ts` | `proxy.ts` | 같음 |
| 쿠키 다루기 | `getAll` / `setAll`, `setAll` 이 주는 응답 헤더도 같이 붙임 | `proxy.ts`·`lib/db/server.ts` 가 같은 방식 | 같음 |
| 서버에서 로그인 확인 | `getSession()` 을 믿지 말 것 | `getSession()` 을 쓰는 곳 없음 (`getUser()` 만) | 같음 |
| proxy 안에서 부르는 함수 | `getClaims()` (토큰 서명을 그 자리에서 확인) | `getUser()` (매번 Supabase 인증 서버에 물어봄) | **다름** |

- 다른 점: 로그인한 사람이 화면을 옮길 때마다 인증 서버에 한 번씩 다녀온다. 로그인하지 않은 사람은 세션이 없어 다녀오지 않는다.
- **지금은 바꾸지 않는다.** 로그인은 시연의 중심이 아니고(로그인 없이 끝까지 쓸 수 있음), 마감 3일 전에 인증 흐름을 바꿨다가 깨지면 잃는 것이 더 크다. 1/11 뒤에 `getClaims()` 로 바꾸고 로그인 유지·갱신을 다시 확인한다.

## 2. 끌어서 옮기기 (dnd-kit 공식 예제)

| 항목 | 공식 예제 | 길잡이 (`components/roadmap/RoadmapEditor.tsx`) |
|---|---|---|
| 마우스·터치 구분 | 센서를 따로 두고 터치는 길게 눌러 시작 | `MouseSensor`(8px 움직이면 시작), `TouchSensor`(0.25초 누르면 시작) |
| 키보드로 옮기기 | `KeyboardSensor` + `sortableKeyboardCoordinates` | 같음 |
| 화면 읽기 프로그램 안내 | `announcements` | 우리말 안내를 넣어 둠 |

다른 점 없음.

## 3. 공개된 학위 계획 도구

본 것 (README 기준): https://github.com/UTDNebula/planner , https://github.com/csesoc/circles , https://github.com/qu8n/pennplanner

| 기능 | 다른 도구 | 길잡이 |
|---|---|---|
| 학기 칸에 끌어 놓기 | 있음 | 있음 |
| 졸업요건을 바로 판정 | 있음 | 있음 (총학점·전공) |
| **선수과목 경고** | 세 곳 모두 있음 | **없음** |
| 희망 직무에서 트랙 추천 | 없음 | 있음 |
| 판정마다 근거·출처·기준일 | 확인 못 함 | 있음 |

- 선수과목 경고는 학생에게 쓸모가 크지만 `data/rules/courses.csv` 에 선수과목 열이 없다. 데이터 없이 만들면 규정을 지어내게 되므로 만들지 않는다 (AGENTS.md 4-1). 학교 자료에서 선수과목을 확인할 수 있으면 다음 단계 후보다.

## 4. 같이 찾아서 고친 것 (비교와 별개)

| 무엇 | 어떻게 | PR |
|---|---|---|
| `ws` 보안 경고 (높음 1건) | 8.23.1 → 8.23.4 | #165 |
| 서버 묶음에 테스트·문서 파일이 딸려 감 (이슈 #58) | 규칙 CSV만 들어가게. `api/find` 묶음 522 → 185개 파일, 추적 경고 2 → 0 | #167 |
| 기본 정보를 넣고 나면 보던 화면으로 못 돌아감 | 저장 뒤 "졸업요건 판정으로 돌아가기" | #166 |
