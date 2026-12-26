# 디자인 규칙 (한 장)

> 2026-12-24 Claude 작성 (임솔 결정 2. UI 정리). **2026-12-26 개정: 학교 스마트자기관리시스템(hsportal.hansung.ac.kr) 분위기에 맞춰 초록 → 한성 파랑으로 바꿨다 (임솔 요청).** 학교 로고·학교 그림은 쓰지 않는다.
> 코드의 값은 `app/globals.css` 의 `@theme` **한 곳**에 둔다 (T-046). Tailwind 4라 `tailwind.config` 파일은 만들지 않는다.
> 새 화면과 고치는 화면은 이 규칙을 따른다. 규칙에 없는 값이 필요하면 PR 설명에 이유를 쓰고 이 문서에 한 줄 더한다.

## 1. 원칙
- 학생이 한 화면에서 **할 일 하나**를 바로 찾게 한다. 화면마다 주된 버튼(채운 파랑)은 하나만 둔다.
- 꾸밈보다 읽기 쉬움. 그림자·그라데이션·애니메이션을 쓰지 않는다 (포커스·펼침 정도만). 홈 파란 띠의 길 그림만 예외.
- 휴대폰(375px)부터 짠다. 가로 스크롤이 생기면 안 된다. 넓은 화면은 최대 폭 `max-w-6xl`.

## 2. 색

| 이름 (`@theme`) | 값 | 쓰는 곳 |
|---|---|---|
| `brand` | `hsu-800` #0B4DA2 (학교 대표 파랑) | 주된 버튼, 파란 구역 메뉴 띠, 링크 글자, 칸 이름(작은 파란 글자) |
| `brand-strong` | `hsu-950` #1D2475 (남색) | 로고 글자, 강조 제목 |
| `brand-soft` | `hsu-50` | 이번 학기 칸, 안내 칸 배경 |
| `accent` | `hsu-yellow` #FFC240 | 홈 첫 버튼, 홈 띠의 강조 글자. 한 화면에 한 번만 |
| `focus` | `hsu-700` | 포커스 테두리 (`outline-2 outline-offset-2`) |
| `ink` | #222222 | 본문·제목 글자 |
| `ink-muted` | #666666 | 설명·보조 글자 |
| `line` | #E6E6E6 | 카드 테두리, 표 줄 (입력칸 테두리는 #CCCCCC, `globals.css` base) |
| `page` / `surface` | #F8F8F8 / white | 회색 띠·칸 바탕 / 카드 바탕. 화면 바탕은 흰색 |
| 제목 띠 | #F3F4F8 | 화면 위 회색 제목 띠 (`components/layout/PageTitle`) |
| `warn` / `warn-soft` | 글자 `amber-950` / 배경 `amber-50` | 확인이 필요한 안내, "예시 데이터" 띠 |
| `danger` / `danger-soft` | 글자 `red-700` / 배경 `red-50` | 오류, 지우기 버튼 |
| 부족 표시 | `hsu-pink` #E91E63 / `pink-50` | 졸업요건 카드 "부족" 왼쪽 띠·뱃지 |

- 상태 색은 글자와 함께 쓴다. 색만으로 충족/부족을 구분하지 않는다 ("충족"·"부족" 글자, 아이콘은 보조).
- 글자와 배경의 대비는 본문 4.5:1 이상. 위 짝은 모두 이 기준을 넘는다. 다른 짝을 쓰면 확인한다.

## 3. 글자
- 글꼴: 글꼴 목록 맨 앞에 나눔스퀘어를 두어 기기에 깔려 있으면 쓰고, 없으면 Apple SD 산돌고딕·맑은 고딕. **바깥 글꼴 서버에서 받아 오지 않는다** (접속 기록이 남는 곳이 늘고 첫 화면이 늦어질 수 있어서, 2026-12-26 리뷰). 꼭 넣으려면 OFL 글꼴 파일을 저장소에 넣고 `next/font/local` 로 싣는다.
- 크기: 본문 `text-base`(16px), 보조 `text-sm`, 아주 작은 출처·기준일만 `text-xs`. 화면 제목 `text-2xl`(휴대폰) ~ `text-3xl`, 칸 제목 `text-lg`~`text-xl`. 홈 로고 글자만 그보다 크게.
- 굵기: 제목 `font-extrabold`, 버튼·라벨 `font-bold`, 본문 보통 (나눔스퀘어는 400·700·800만 있다).
- 줄 간격: 긴 설명은 `leading-relaxed`.

## 4. 간격·모양
- 간격은 4의 배수만 (`2`·`3`·`4`·`6`·`8`). 카드 안쪽 `p-4`(휴대폰) / `p-6`, 칸과 칸 사이 `gap-4` / `gap-6`.
- 모서리: 학교 사이트처럼 각지게. 카드·버튼 `rounded-md`, 뱃지 `rounded-sm`, 입력칸 `rounded` (4px). 둥근 건 상단 로그인 버튼과 바로가기 동그라미만.
- 누르는 것의 높이는 최소 44px (`min-h-11`).

## 5. 부품

| 부품 | 규칙 |
|---|---|
| 카드 | `rounded-md border border-line bg-surface p-5 sm:p-6`. 중요한 칸은 위 테두리 `border-t-2 border-t-brand`. 칸 이름은 `text-sm font-bold text-brand` |
| 주된 버튼 | `min-h-11 rounded-md bg-brand px-4 font-bold text-white hover:bg-hsu-900`, 누를 수 없을 때 `opacity-50` + `aria-disabled` 또는 `disabled` |
| 보조 버튼 | 흰 바탕 `border border-brand text-brand`. 지우기는 `danger` 글자 + 확인 단계 |
| 링크 | `text-brand underline underline-offset-4`. 바깥 링크는 새 탭 + `rel="noopener noreferrer"` |
| 표 | 위 2px 진한 선, 머리줄 #F8F8F8 굵게 (`globals.css` base), 줄 `border-b border-line`, 숫자는 오른쪽 정렬. 휴대폰에서 칸이 넘치면 표 대신 카드 목록으로 |
| 상태 표시 | 뱃지 + 카드 왼쪽 띠: 충족 `brand`(흰 글자), 계획대로면 충족 `hsu-100`, 부족 `pink`, 졸업 위험 `amber`, 판정 안 함 `slate-100` + 이유 |
| 안내 띠 | `warn` 색, 화면 맨 위 한 줄, 닫기 없이 |
| 공통 메뉴 | 흰 상단(작은 글씨 줄 + 굵은 큰 메뉴) + 파란 구역 메뉴 띠(메뉴가 2개 이상인 구역만)(`components/layout/SectionNav`, 구역은 `sections.ts`). SCREENS 확정 26, T-046 |
| 화면 제목 | 회색 띠에 왼쪽 큰 제목, 오른쪽 위치(홈 › 구역 › 화면). 화면 안에 h1 이 따로 있으면 `as="p"`. 휴대폰에서는 제목 한 줄만(설명·위치 숨김). 편집·졸업요건 화면은 띠를 두지 않는다 (핵심 정보를 첫 화면에, 12/26 테스트·리뷰) |
| 칸 제목(h2) | 왼쪽 파란 막대 `h-5 w-1 bg-brand` + `text-xl font-extrabold` |
| 탭 | 선택된 탭은 파란 칸(흰 글자), 나머지는 회색 칸, 아래 2px 파란 선 |

## 6. 문구
- AGENTS.md 8장: 학생이 바로 이해하는 쉬운 말, 학사 용어는 처음 나올 때 풀어 쓴다.
- 뺀 기능 이름은 화면에 남기지 않는다 (예: 지키다 설명의 "트랙 변경·휴학").
- 숫자는 단위와 함께: "39학점", "3개".
