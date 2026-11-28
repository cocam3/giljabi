# 학교 교육과정 데이터 수집

학교 페이지에서 읽을 수 있는 내용만 `private/data-draft/` 로 초안화합니다. 초안은 검토 후 사람이 `data/rules/` 에 직접 반영합니다.

1. `targets.csv` 에 트랙 ID, 이름, 단과대학, 주야간, 운영상태, 교육과정 URL, 졸업요건 URL을 입력합니다. URL은 `hansung.ac.kr` 또는 하위 도메인만 허용됩니다.
2. `npm run data:fetch` 를 실행합니다. 페이지는 순서대로 요청하고 저장본이 있으면 재사용합니다. 다시 받으려면 `npm run data:fetch -- --refresh` 를 씁니다. 네트워크 없이 저장본만 변환하려면 `npm run data:fetch -- --offline` 을 씁니다.
3. `npm run data:validate` 를 실행합니다. 다른 폴더와 비교하려면 `--dir` 또는 `--compare` 를 지정합니다.
4. `private/data-draft/validation-report.md` 와 `manual-todo.csv` 를 확인합니다.
5. 이미지·PDF·HWP·iframe 및 판독이 애매한 행은 원본 페이지를 열어 손으로 확인합니다.
6. 사람이 확인한 CSV를 `data/rules/` 로 직접 복사합니다.
7. `data/` 브랜치에서 PR을 엽니다. Code Owner 승인을 받습니다. 첫 데이터 PR에서는 `data/rules/README.md` 의 표 끊김도 함께 바로잡습니다.

`data/rules/` 는 스크립트의 출력 대상이 아닙니다. `requirements.csv` 행은 적용 학번과 트랙 조건을 사람이 판단해 작성하며, 스크립트는 졸업요건 표를 `requirements-raw/{track_id}.csv` 에 원문 형태로만 보관합니다.
