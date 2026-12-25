# 디자인 규칙 (한 장)

> 2026-12-24 Claude 작성 (임솔 결정 2. UI 정리). 지금 코드에서 가장 많이 쓰는 값을 규칙으로 굳힌 것이다. **색은 지금 초록을 그대로 쓴다.**
> 코드의 값은 `app/globals.css` 의 `@theme` **한 곳**에 둔다 (T-046). Tailwind 4라 `tailwind.config` 파일은 만들지 않는다.
> 새 화면과 고치는 화면은 이 규칙을 따른다. 규칙에 없는 값이 필요하면 PR 설명에 이유를 쓰고 이 문서에 한 줄 더한다.

## 1. 원칙
- 학생이 한 화면에서 **할 일 하나**를 바로 찾게 한다. 화면마다 주된 버튼(채운 초록)은 하나만 둔다.
- 꾸밈보다 읽기 쉬움. 그림자·그라데이션·애니메이션을 쓰지 않는다 (포커스·펼침 정도만).
- 휴대폰(375px)부터 짠다. 가로 스크롤이 생기면 안 된다. 넓은 화면은 최대 폭 `max-w-6xl`.

## 2. 색

| 이름 (`@theme`) | 지금 Tailwind 값 | 쓰는 곳 |
|---|---|---|
| `brand` | `emerald-800` | 주된 버튼 배경, 링크 글자, 선택된 메뉴 밑줄 |
| `brand-strong` | `emerald-900` | 제목 글자, 버튼 누를 때 |
| `brand-soft` | `emerald-50` | 선택된 칸·추천 칸 배경 |
| `focus` | `emerald-700` | 포커스 테두리 (`outline-2 outline-offset-2`) |
| `ink` | `slate-900` | 본문 글자 |
| `ink-muted` | `slate-600` | 설명·보조 글자 (`slate-500` 은 아주 작은 보조만) |
| `line` | `slate-200` | 카드 테두리, 표 줄 (입력칸 테두리는 `slate-300`) |
| `page` / `surface` | `slate-50` / `white` | 화면 바탕 / 카드 바탕 |
| `warn` / `warn-soft` | 글자 `amber-950` / 배경 `amber-50` | 확인이 필요한 안내, "예시 데이터" 띠 |
| `danger` / `danger-soft` | 글자 `red-700` / 배경 `red-50` | 오류, "부족" 상태, 지우기 버튼 |

- 상태 색은 글자와 함께 쓴다. 색만으로 충족/부족을 구분하지 않는다 ("충족"·"부족" 글자, 아이콘은 보조).
- 글자와 배경의 대비는 본문 4.5:1 이상. 위 짝은 모두 이 기준을 넘는다. 다른 짝을 쓰면 확인한다.

## 3. 글자
- 글꼴: 시스템 글꼴 (`font-sans`). 웹 글꼴을 내려받지 않는다.
- 크기: 본문 `text-base`(16px), 보조 `text-sm`, 아주 작은 출처·기준일만 `text-xs`. 화면 제목 `text-2xl`(휴대폰) ~ `text-3xl`, 칸 제목 `text-lg`~`text-xl`. 홈 로고 글자만 그보다 크게.
- 굵기: 제목 `font-bold`, 버튼·라벨 `font-semibold`, 본문 보통.
- 줄 간격: 긴 설명은 `leading-relaxed`.

## 4. 간격·모양
- 간격은 4의 배수만 (`2`·`3`·`4`·`6`·`8`). 카드 안쪽 `p-4`(휴대폰) / `p-6`, 칸과 칸 사이 `gap-4` / `gap-6`.
- 모서리: 카드 `rounded-xl`, 버튼·입력칸 `rounded-lg`, 작은 표시(뱃지) `rounded-full`. `rounded-2xl` 은 홈 큰 칸에만.
- 누르는 것의 높이는 최소 44px (`min-h-11`).

## 5. 부품

| 부품 | 규칙 |
|---|---|
| 카드 | `rounded-xl border border-line bg-surface p-4 sm:p-6`. 카드 안 제목은 `text-lg font-bold text-brand-strong` |
| 주된 버튼 | `min-h-11 rounded-lg bg-brand px-4 font-semibold text-white`, 누를 수 없을 때 `opacity-50` + `aria-disabled` 또는 `disabled` |
| 보조 버튼 | 흰 바탕 `border border-brand text-brand`. 지우기는 `danger` 글자 + 확인 단계 |
| 링크 | `text-brand underline underline-offset-4`. 바깥 링크는 새 탭 + `rel="noopener noreferrer"` |
| 표 | 머리줄 `bg-page font-semibold`, 줄 `border-b border-line`, 숫자는 오른쪽 정렬. 휴대폰에서 칸이 넘치면 표 대신 카드 목록으로 |
| 상태 표시 | 충족 `brand-soft` 바탕 + "충족", 계획대로면 충족 `surface` + 초록 테두리, 부족 `danger-soft` + "부족", 판정 안 함 `slate-100` + 이유 |
| 안내 띠 | `warn` 색, 화면 맨 위 한 줄, 닫기 없이 |
| 공통 메뉴 | SCREENS 확정 26, T-046 |

## 6. 문구
- AGENTS.md 8장: 학생이 바로 이해하는 쉬운 말, 학사 용어는 처음 나올 때 풀어 쓴다.
- 뺀 기능 이름은 화면에 남기지 않는다 (예: 지키다 설명의 "트랙 변경·휴학").
- 숫자는 단위와 함께: "39학점", "3개".
