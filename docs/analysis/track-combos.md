# 트랙 조합 10가지 분석 (#117)

- 기준: `origin/main` `data/rules/courses.csv` (과목 코드 기준), `REQ-MAJOR-TRACK-2016` = 39학점
- 중복 인정 규정: **찾지 못함** (트랙가이드 확인 필요, 출처 없는 규정은 추정 기재하지 않음)
- 두 트랙 모두 인정할 때(표의 추가 학점 기준): `39 + max(0, 39 - overlap_credits)` (양방향 동일)
- 한 트랙에만 인정할 때(앱 기준, DECISIONS 2026-12-28 P-15): 겹치는 과목이 있어도 줄지 않아 모든 조합 78학점
- 참고: 겹치는 과목 수·학점은 `data/rules/courses.csv`의 **개설 과목 목록 기준**입니다(예: 빅데이터 44과목 중 37과목). 학생이 실제로 수강할 과목이 그만큼 겹친다는 뜻이 아닙니다.

| 부담 순위 | 조합 | 겹치는 과목 | 겹치는 학점 | 추가 학점(A→B) | 추가 학점(B→A) | 규정 |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 공동 1 | `ai_application + bigdata` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 공동 1 | `ai_application + digital_contents_vr` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 공동 1 | `ai_application + mobile_software` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 공동 1 | `ai_application + web_engineering` | 0 | 0 | 78 | 78 | 찾지 못함 |
| 공동 5 | `bigdata + digital_contents_vr` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 공동 5 | `bigdata + mobile_software` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 공동 5 | `bigdata + web_engineering` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 공동 5 | `digital_contents_vr + mobile_software` | 35 | 105 | 39 | 39 | 찾지 못함 |
| 공동 5 | `digital_contents_vr + web_engineering` | 37 | 111 | 39 | 39 | 찾지 못함 |
| 공동 5 | `mobile_software + web_engineering` | 38 | 114 | 39 | 39 | 찾지 못함 |
