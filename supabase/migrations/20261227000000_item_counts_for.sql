begin;

-- 기존 행은 NULL을 유지하며 앱에서는 선택하지 않은 과목을 1트랙에 센다.
-- 행 단위 권한과 공개 로드맵 함수는 기존 정책·반환 열을 그대로 유지한다.
alter table public.roadmap_items
  add column counts_for text null check (counts_for in ('track1', 'track2'));

commit;
