# 작업지시서 T-050: Supabase 일시정지 막기 (하루 한 번 자동 실행)

> Claude가 작성하고, Codex가 수행하고, 사람이 승인한다.
> 2026-12-24 작성 (임솔 결정 4). 무료 Supabase 프로젝트는 오래 쓰지 않으면 일시정지된다 (PENDING P-03). 1/4 제출 ~ 1/11 시연 동안 심사위원이 접속할 수 있어야 한다.

## 담당
- 지시서 작성: Claude
- 구현: Codex (임솔 쪽)
- 확인: 2junewoo. `.github/` 는 Code Owner 경로라 Code Owner 승인(kyu0lee)도 받는다
- 브랜치: `ci/T-050-supabase-keepalive`

## 목표 (한두 문장)
GitHub Actions가 하루 한 번 배포 주소의 공개 API를 불러 Supabase DB를 깨워 두고, 실패하면 Actions 화면에서 바로 보인다.

## 배경
- 12/24 확인: 레포에 자동 실행은 CI(`.github/workflows/ci.yml`) 하나뿐이고 일시정지 방지는 없다.
- `GET https://giljabi-gamma.vercel.app/api/roadmaps` (공개 로드맵 목록)는 로그인 없이 200을 돌려주고 서버에서 Supabase를 읽는다. 이것을 부르면 **비밀값 없이** DB 활동이 생긴다. Supabase 키를 Actions에 넣지 않는다.

## 해야 할 일
1. `.github/workflows/keepalive.yml`
   - `on: schedule: - cron: '17 0 * * *'` (매일 09:17 KST) + `workflow_dispatch`
   - `permissions: {}` (아무 권한 없음), `timeout-minutes: 5`
   - 한 단계: `curl --fail --silent --show-error --max-time 30 --retry 3 --retry-delay 20 "https://giljabi-gamma.vercel.app/api/roadmaps?limit=1"` 의 HTTP 상태만 확인 (응답 본문을 로그에 찍지 않는다). `limit` 같은 매개변수가 그 API에 없으면 매개변수 없이
   - 주소는 워크플로 `env` 한 곳에 둔다
2. 실패 시 Actions가 실패로 표시되는 것으로 충분하다 (알림 서비스 추가 안 함).
3. `docs/SUPABASE.md` 8절 체크리스트에 한 줄: "일시정지 방지: keepalive 워크플로 (매일 09:17)".

## 건드릴 파일
- `.github/workflows/keepalive.yml`(새), `docs/SUPABASE.md`(한 줄)

## 건드리면 안 되는 파일
- `.github/workflows/ci.yml`, `app/**`, `lib/**`, `supabase/**`, `package.json`

## 필요한 데이터
- 없음

## 완료 조건
- [ ] merge 뒤 Actions 화면에서 `workflow_dispatch` 로 한 번 돌려 성공 (Claude 또는 임솔이 확인하고 PR에 댓글)
- [ ] 워크플로에 비밀값·토큰이 없다
- [ ] 사용 기록(T-033)이 생기면 이 요청이 학생 사용으로 세지지 않는지 확인 (지금은 없음)

## 하지 말 것
- Supabase service role 키·DB 비밀번호를 Actions secret으로 넣기
- 하루 한 번보다 자주 부르기

## 보고 형식 (Codex가 끝나고 남길 것)
- 바꾼 파일 목록
- 수동 실행 결과 링크
