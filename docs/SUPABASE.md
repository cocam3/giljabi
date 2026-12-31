# Supabase 설정 안내 (T-026 1부)

임솔이 대시보드에서 따라 하는 설정이다. 1부는 DB 테이블과 접근 권한만 만든다.
구글 로그인에 필요한 외부 설정도 아래에 안내하지만, 앱의 로그인 경로는 T-026 2부에서 구현한다.
계정에 로드맵을 저장하는 연결은 T-028에서 한다. 실제 키 없이도 테스트와 빌드를 실행할 수 있다.

## 0. 키 없이 개발하기

Supabase 키가 없는 상태에서 `npm run dev`를 실행하면 개발용 가짜 로그인을 쓸 수 있다.
학생은 `http://localhost:3000/api/auth/login`, 관리자는 `http://localhost:3000/api/auth/login?as=admin`에 접속한다.
`/api/auth/me`에서 `devMode: true`와 로그인·관리자 여부를 확인한다.

실제 키를 `.env.local`에 넣고 개발 서버를 재시작하면 자동으로 실제 Supabase 로그인을 사용한다.
Vercel 배포와 production 실행에서는 가짜 로그인이 켜지지 않는다.

## 1. 프로젝트 만들기

1. [Supabase 대시보드](https://supabase.com/dashboard)에 로그인하고 새 프로젝트를 만든다.
2. 무료 등급(Free)을 선택한다. DB 비밀번호는 비밀번호 관리 도구에 보관한다.
3. 지역은 구체적인 지역 목록에서 **서울 `ap-northeast-2`** 을 선택한다.
4. 생성이 끝날 때까지 기다린다. 프로젝트 URL을 확인한다.

지역 선택 근거: [Supabase 지역 안내](https://supabase.com/docs/guides/platform/regions).

## 2. 테이블과 접근 권한 적용하기

1. 프로젝트의 **SQL Editor**에서 새 쿼리를 연다.
2. 저장소의 `supabase/migrations/20261128000000_init.sql` 전체를 복사해 붙여 넣는다.
3. 실행하고 오류가 없는지 확인한다. `begin`부터 `commit`까지 한 번에 실행한다.
4. Table Editor에서 아래 8개 테이블과 RLS 활성화를 확인한다.

| 테이블 | 용도 | 로그인한 학생의 접근 |
|---|---|---|
| `profiles` | 기본 정보: 입학 연도 1000~9999, 주간·야간, 학년 1~4, 학기 1·2 | 자기 행만 읽기·추가·수정·삭제 |
| `roadmaps` | 로드맵 목록: 이름 1~40자, 계절 학기 표시(`show_seasonal`, 기본 꺼짐), 대표 여부(`is_main`) | 자기 행만 읽기·추가·수정·삭제, 계절 학기 표시도 변경 가능, 숨김·가져간 수는 학생이 바꿀 수 없음 |
| `roadmap_items` | 학기별 항목: `course`·`otherCourse`·`extracurricular`·`academic`·`external` 5종, 이름 필수, 메모 200자 이하 | 자기 행만 접근, 추가·수정 시 자기 로드맵인지도 확인 |
| `five_year_plans` | 로드맵마다 졸업 후 5년 계획 하나: `roadmap_id` 기본키·로드맵 삭제 시 함께 삭제, `entries jsonb` 5칸 배열 | 자기 행만 접근, 추가·수정 시 자기 로드맵인지도 확인, 공개 로드맵과 별도 테이블로 항상 비공개 |
| `non_credit_checks` | 비학점 요건 체크 | 자기 행만 읽기·추가·수정·삭제 |
| `admins` | 관리자 여부 | 자기 행만 읽기 |
| `usage_anon` | 익명 사용 기록 자리 | 접근 정책 없음 |
| `usage_flows` | 가명 ID 사용 흐름 자리 | 접근 정책 없음, 로그인 계정과 연결 없음 |

T-004 형식을 T-028에서 옮길 수 있도록 `course`의 `courseName`은 항목의 `name`에 저장한다.
`course`는 `course_code`·`track_id`·`credits`, `otherCourse`는 `credits`가 필수다.
두 교과 종류 외에는 `credits`를, `course` 외에는 `course_code`·`track_id`를 저장할 수 없다.
`program_id`는 `extracurricular`에서만, `md_id`는 `academic`에서만 선택적으로 저장한다.
`external`은 `category`가 필수이며 값은 `어학시험`·`자격증`·`인턴`·`대외활동`·`기타` 중 하나다. 다른 종류에서는 `category`를 저장할 수 없다.
`is_main`은 T-004의 `primaryRoadmapId`에 해당하며 사용자당 하나만 허용한다.

모든 `text` 열에 길이 상한을 둔다. ID류는 1~64자, 과목 코드는 1~32자, 항목 이름은 1~100자,
화면 이름(`screen`·`prev_screen`)은 1~64자다. 로드맵 이름은 1~40자, 희망 진로는 100자 이하, 메모는 200자 이하다.
주야간은 2자, 학기 키는 3자, 항목 종류는 15자, 교외활동 분류는 4자 이하이며 각각 허용 값도 검사한다.
이 숫자는 **학교 규칙이 아닌 입력 상한**이다. 학교 CSV의 실제 최대 길이는 아직 확인 전이다.
선택적인 ID는 빈 문자열 대신 `null`을 쓰고, 희망 진로·메모는 빈 문자열을 허용한다.

5년 계획의 각 칸은 칩 배열과 500자 이하 글로 구성된다(T-004).
DB는 `entries`가 정확히 5칸인 배열이고 텍스트 표현이 16,000바이트 이하인지 검사한다.
각 칸의 칩·글 형식 검증은 T-028 서버 저장에서 연결한다. 기존의 `body` 열은 쓰지 않는다.

새 프로젝트에 한 번 적용하는 초기 SQL이다. 적용을 마친 프로젝트에 다시 실행하지 않는다.
실패했다면 오류를 확인하고 트랜잭션이 취소됐는지 살핀 뒤 재시도한다.
Table Editor는 높은 권한으로 보일 수 있어, 거기서 행이 보인다는 것만으로 학생 권한 검증을 대신하지 않는다.
현재 자동 테스트는 SQL 문자열을 검사하며 실제 DB에서 권한을 실행해 확인하지는 않는다.

사용 기록의 수집·삭제 정책은 T-033, 공개 로드맵은 T-029에서 추가한다.
공개 여부를 켜도 현재 SQL에는 남의 로드맵을 읽는 정책이 없다.
관리자 역시 학생의 비공개 원본을 읽는 정책이 없다.

## 3. 구글 로그인 외부 설정하기

1. Google Cloud에서 프로젝트를 준비하고 Google Auth Platform의 동의 화면(앱 이름·대상 사용자)을 설정한다. 테스트 상태라면 테스트할 Google 계정을 대상에 추가한다.
2. OAuth 클라이언트를 **웹 애플리케이션** 유형으로 만든다. JavaScript 원본에는 `http://localhost:3000`과 실제 Vercel 사이트 주소를 넣는다.
3. Google의 승인된 리디렉션 URI에는 아래 **Supabase 주소**를 넣는다. 프로젝트의 Authentication → Providers → Google에 표시된 주소와 맞춘다.

   ```text
   https://<프로젝트>.supabase.co/auth/v1/callback
   ```

4. Supabase의 Authentication → Providers → Google을 켜고 Google 클라이언트 ID와 클라이언트 보안 비밀번호(Client Secret)를 입력해 저장한다. 보안 비밀번호를 앱 코드나 공개 환경변수에 넣지 않는다.
5. Supabase의 Authentication → URL Configuration을 연다.
   - **Site URL**은 앱의 첫 주소 한 개다. 로컬 준비 중에는 `http://localhost:3000`, 배포를 준비하면 `https://<실제-Vercel-도메인>`으로 설정한다.
   - **Redirect URLs**에는 `http://localhost:3000/api/auth/callback`과 `https://<실제-Vercel-도메인>/api/auth/callback`을 모두 추가한다.
   - 2부에서 콜백 URL에 `?next=...`를 붙이면 해당 주소도 허용 목록과 일치해야 한다. 로컬용 `http://localhost:3000/api/auth/callback?next=**` 및 실제 배포 도메인의 같은 콜백 패턴을 추가한다. 배포 도메인은 정확히 지정하고 모든 도메인을 허용하는 패턴은 넣지 않는다.

Google의 콜백은 Supabase로, Supabase의 Redirect URLs는 우리 앱으로 돌아오는 주소다.
설정 근거: [구글 로그인 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-google),
[돌아올 주소 설정](https://supabase.com/docs/guides/auth/redirect-urls).
이 설정만으로 1부에서 앱 로그인이 동작하지는 않는다. 2부 구현 후 로그인 동작을 확인한다.

## 4. 로컬과 Vercel 환경변수 넣기

1. Supabase 프로젝트 설정의 API 항목에서 프로젝트 URL과 **anon 키**(Legacy API Keys의 `anon`)를 확인한다.
2. `.env.example`을 복사해 `.env.local`을 만들고 다음 두 값만 채운다.

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<프로젝트>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon 키>
   ```

3. Vercel 프로젝트 Settings → Environment Variables에도 같은 이름과 값을 넣는다. 사용할 Production·Preview·Development 환경을 선택하고 다시 배포한다.
4. 로컬 개발 서버를 사용 중이면 재시작한다. `.env.local`은 커밋하지 않는다.

**service role 키는 이 단계에서 쓰지 않는다. 어디에도 붙여 넣지 않는다.**
나중에 쓰더라도 서버에서만 쓰며 `NEXT_PUBLIC_` 이름에 넣지 않는다.
anon 키로는 RLS가 허용하는 범위만 접근할 수 있다.

## 5. 관리자 계정 넣기

2부에서 실제 로그인을 한 뒤 Supabase의 Authentication → Users에서 해당 계정의 UUID를 복사한다.
SQL Editor에서 아래 `<uuid>`를 바꾸고 실행한다.

```sql
insert into public.admins (user_id) values ('<uuid>');
```

이메일을 `admins`나 다른 앱 테이블에 복사하지 않는다. 관리자 추가·변경·삭제는 사람이 SQL Editor에서 한다.
계정을 삭제하면 해당 계정의 기본 정보·로드맵·항목·5년 계획·비학점 체크·관리자 행도 삭제된다.
사용 기록은 계정과 연결하지 않으므로 계정 삭제로 함께 지워지지 않는다. 가명 기록 삭제 방식은 T-033에서 정한다.

## 6. 1년 1,400명 기준 용량 어림

아래는 측정값이나 학교 규칙이 아닌 **계획용 가정**이다. 1년 1,400명이 모두 계정 저장을 사용하고,
1인당 로드맵 3개, **로드맵 하나당 항목 60개(총 180개)와 5년 계획 하나(총 3개)**, 비학점 체크 10개를 저장한다고 가정한다.
평균 글 길이는 로드맵 이름 20자·희망 진로 50자·항목 이름 30자·메모 70자로 잡았다.
5년 계획은 로드맵마다 5칸에 글 총 2,000자(칸당 평균 400자), 칸당 칩 2개를 저장한다고 가정한다.
텍스트 ID는 평균 영문·숫자 16자, 과목 코드는 12자, 화면 이름은 16자로 가정한다.
한글은 UTF-8 3바이트, 영문·숫자는 1바이트로 보고 고정 열·행 부가 공간·JSON 구조를 어림해 행 크기를 정했다.
로드맵은 계절 학기 표시를 포함해 640 B, 항목은 종류별 추가 ID·분류를 반영해 512 B에서 640 B로 갱신했다.
5년 계획은 로드맵 ID와 JSON 칩·글을 포함해 행당 8,192 B로 잡았다. 이는 입력 최대 크기가 아닌 평균 사용 가정이다.
실제 글 길이·종류별 선택 열·JSON 저장 방식·인덱스에 따라 달라진다.

사용 기록은 동의율 30%, 하루 화면 방문 10번, 한 학기 30일, 연 2학기로 가정한다.
동의 안 한 70%는 방문마다 익명 행 하나, 동의한 30%는 방문마다 흐름 행 하나를 만든다고 가정한다.
현재는 수집하지 않으며, 이 행 수는 T-033 구현 후의 예상이다. 실제 보관 기간은 정하지 않았다.
관리자는 학생 1,400명과 별개로 총 3명이라고 가정한다.

계산은 **행 하나 크기 × 1인당 행 수 × 1,400**이며, MB는 1,000,000바이트로 계산한다.

| 테이블 | 행 하나 크기(어림) | 1인당 행 수 가정 | 계산 | 예상 MB |
|---|---:|---:|---|---:|
| `profiles` | 160 B | 1 | 160 × 1 × 1,400 | 0.224 |
| `roadmaps` | 640 B | 3 | 640 × 3 × 1,400 | 2.688 |
| `roadmap_items` | 640 B | 180 | 640 × 180 × 1,400 | 161.280 |
| `five_year_plans` | 8,192 B | 3 | 8,192 × 3 × 1,400 | 34.406 |
| `non_credit_checks` | 160 B | 10 | 160 × 10 × 1,400 | 2.240 |
| `admins` | 128 B | 3 / 1,400 (총 3명) | 128 × (3 / 1,400) × 1,400 | 0.000384 |
| `usage_anon` | 160 B | 0.7 × 10 × 30 × 2 = 420 | 160 × 420 × 1,400 | 94.080 |
| `usage_flows` | 224 B | 0.3 × 10 × 30 × 2 = 180 | 224 × 180 × 1,400 | 56.448 |
| **합계** | | | | **351.367** |

행 데이터 합계는 500MB의 **약 70.27%**다. 인덱스·빈 공간 등을 위한 계획상 여유 50%를 더하면
약 **527.050MB(105.41%)**로 500MB를 넘는다. 이 여유율도 가정이며 보장된 상한이 아니다.
Supabase Auth와 시스템 테이블, 기존 데이터는 별도이므로 실제 대시보드의 DB 사용량도 확인해야 한다.
로드맵 항목이 **161.280MB로 가장 크고**, 사용 기록 두 테이블 합계는 **150.528MB**다.
사용 기록 용량은 T-033에서 사람이 정할 보관 기간과 실제 방문 수에 따라 달라진다.
다음 해 데이터가 남으면 누적되므로 매년 같은 용량으로 고정되는 것도 아니다.

무료 등급의 **DB 500MB**와 **1주일 비활동 뒤 일시정지**는 [Supabase 요금 페이지](https://supabase.com/pricing) 기준이다.
아래 확인 날짜는 사람이 설정하면서 최신 한도를 확인해 채운다.

| 확인할 항목 | 요금 페이지 기준 | 확인 날짜 |
|---|---|---|
| 무료 등급 DB 크기 | 프로젝트당 500MB | |
| 무료 등급 일시정지 | 1주일 동안 요청이 없으면 일시정지 | |

**API 설정의 Max rows는 기본값 1,000보다 낮추지 않는다.** 로드맵 목록을 1,000줄씩 나눠 읽는데, 이 값이 더 작으면 첫 묶음만 읽고 오류 없이 끝나 항목이 빠져 보인다 (T-040, #98 리뷰).

## 7. 무료 등급 일시정지 대비 — 직접 확인 (2026-12-20 임솔)

| 후보 | 장점 | 단점·확인할 점 |
|---|---|---|
| 시연·테스트 전날 대시보드에서 상태 확인·재시작, 당일 다시 확인 | 추가 자동화 없이 직접 준비 상태를 확인할 수 있다 | 담당자가 확인 시간을 잡아야 하고 재시작 대기 시간이 있을 수 있다 |
| 정기 요청을 보내는 예약 작업 | 확인을 잊을 가능성을 줄인다 | 예약 작업·실패 알림 관리가 필요하며 실제 비활동 판정과 운영 정책을 확인해야 한다 |

**결정 (2026-12-20 임솔): 첫 번째.** 임솔이 12/22·12/23·12/24(사용성 테스트)와 1/10·1/11(시연)에 대시보드에서 상태를 확인한다. 예약 작업은 만들지 않는다.
보관 기간·동의 문구도 T-033에서 사람이 정한다.

## 8. 실제 연결 상태 (2026-12-22)

설정은 CLI(`npx supabase`, `npx vercel`)로 했고, 비밀값은 화면·로그·커밋에 남기지 않았다. service role 키는 쓰지 않았다.

- [x] Supabase 프로젝트 `giljabi` (서울 `ap-northeast-2`, 무료). DB 비밀번호는 임솔이 보관
- [x] 마이그레이션 두 개 적용 (`20261128000000_init.sql`, `20261219000000_public_roadmaps.sql`). SQL로 확인: 테이블 9개 모두 RLS 켜짐, 공개 로드맵 함수 4개
- [x] 마이그레이션 세 개 더 적용 (`20261227000000_item_counts_for.sql` 12/28, `20261228000000_write_limits.sql`·`20261228010000_public_list_speed.sql` 12/29). SQL로 확인: 적용 기록 5개, 새 트리거 4개, 목록 인덱스, 전체 테이블 RLS 켜짐
- [x] 12/30 main `8f63da2` 배포. 배포 주소에서 확인: `/privacy` 열림, 보안 헤더, 함수 지역 `icn1`, 찾다 실제 응답(약 6초), 찾다 → 로드맵 채우기 → 졸업요건 화면
- [x] 구글 로그인 켬. Site URL `http://localhost:3000`, Redirect URLs는 아래 네 개
  - `http://localhost:3000/api/auth/callback`, `http://localhost:3000/api/auth/callback?next=**`
  - `https://giljabi-gamma.vercel.app/api/auth/callback`, `https://giljabi-gamma.vercel.app/api/auth/callback?next=**`
- [x] 학교 계정으로 로컬 로그인 성공 ("관리자가 차단함" 없음). Supabase Users에 구글 계정 1개가 생긴 것을 SQL로 확인
- [x] `.env.local` (커밋하지 않음): Supabase URL·anon 키, `GEMINI_API_KEY`
- [x] Vercel 프로젝트 `giljabi` (sol0404 계정), production `https://giljabi-gamma.vercel.app`. 환경변수 3개를 Production·Preview에 넣음. 배포 주소에서 `/api/auth/me` 응답과 로그인 이동(구글 화면까지) 확인
- [x] Google OAuth 클라이언트의 JavaScript 원본에 `https://giljabi-gamma.vercel.app` 추가 (임솔, 12/22)
- [x] 일시정지 방지: keepalive 워크플로 (매일 09:17 KST, `.github/workflows/keepalive.yml`). merge 뒤 수동 실행 한 번으로 확인 (2026-12-28 성공)
- [ ] 관리자 계정 행 (5절, 필요할 때)
- [x] Gemini 유료 전환 (12/30, 선불 8,000원, 자동 충전 끔). 배포 주소의 `/api/find` 가 실제 추천을 돌려주는 것을 확인

**배포 방법**: cocam3 조직에 Vercel GitHub 앱이 없어 main에 merge해도 자동으로 배포되지 않는다. 깨끗한 main 커밋을 임시 폴더에 풀어(`git archive`) 그 폴더에서 `npx vercel deploy --prod` 한다. 작업 폴더에서 바로 올리면 `private/` 같은 커밋하지 않은 파일이 함께 올라갈 수 있다.
