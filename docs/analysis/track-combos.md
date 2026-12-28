# 트랙 조합 10가지 분석 (#117)

- 기준: `origin/main` `data/rules/courses.csv` (과목 코드 기준), `REQ-MAJOR-TRACK-2016` = 39학점
- 계산 방식: 겹치는 과목을 한 트랙에만 인정할 때 추가 이수 학점 = `39 + max(0, 39 - overlap_credits)` (양방향 동일)
- 중복 인정 규정: **찾지 못함** (트랙가이드 확인 필요, 출처 없는 규정은 추정 기재하지 않음)

| 부담 순위 | 조합 | 겹치는 과목 | 겹치는 학점 | 추가 학점(A→B) | 추가 학점(B→A) | 규정 |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | `ai_application + bigdata` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 2 | `ai_application + digital_contents_vr` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 3 | `ai_application + mobile_software` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 4 | `ai_application + web_engineering` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 5 | `bigdata + digital_contents_vr` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 6 | `bigdata + mobile_software` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 7 | `bigdata + web_engineering` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 8 | `digital_contents_vr + mobile_software` | 35 | 105 | 39 | 39 | 찾지 못함 |
| 9 | `digital_contents_vr + web_engineering` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 10 | `mobile_software + web_engineering` | 38 | 114 | 39 | 39 | 찾지 못함 |

![중복 학점 및 추가 이수 학점](track-combos-overlap.png)
