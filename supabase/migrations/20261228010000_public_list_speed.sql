-- 공개 로드맵 목록은 전에 모든 공개 로드맵의 학기 수를 센 뒤 20개를 골랐다.
-- 먼저 보여 줄 줄만 고르고 그 줄의 학기 수만 세어, 같은 결과를 더 빨리 돌려준다.
begin;

create index roadmaps_public_list_idx
  on public.roadmaps (import_count desc, updated_at desc, id)
  where is_public = true and is_hidden = false;

create or replace function public.list_public_roadmaps(
  p_track_a text, p_track_b text, p_career text, p_example bool, p_limit int, p_offset int
)
returns table (
  id uuid, is_example bool, track1_id text, track2_id text, career text,
  term_count bigint, import_count int, total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with filtered as (
    select r.id, r.is_example, r.track1_id, r.track2_id, r.career, r.import_count, r.updated_at
    from public.roadmaps as r
    where r.is_public = true and r.is_hidden = false
      -- term은 비울 수 없는 열이라 항목이 하나라도 있으면 학기 수가 1 이상이다.
      and exists (select 1 from public.roadmap_items as i where i.roadmap_id = r.id)
      and (nullif(p_track_a, '') is null or r.track1_id = p_track_a or r.track2_id = p_track_a)
      and (nullif(p_track_b, '') is null or r.track1_id = p_track_b or r.track2_id = p_track_b)
      and (nullif(p_career, '') is null
        or pg_catalog.strpos(pg_catalog.lower(r.career), pg_catalog.lower(p_career)) > 0)
      and (p_example is null or r.is_example = p_example)
  ), page as (
    -- 전체 수는 페이지를 자르기 전에 센다. 수정 시각은 정렬에만 쓰고 돌려주지 않는다.
    select f.id, f.is_example, f.track1_id, f.track2_id, f.career, f.import_count, f.updated_at,
      pg_catalog.count(*) over () as total_count
    from filtered as f
    order by f.import_count desc, f.updated_at desc, f.id asc
    limit greatest(1, least(coalesce(p_limit, 20), 50))
    offset greatest(0, least(coalesce(p_offset, 0), 10000))
  )
  select p.id, p.is_example, p.track1_id, p.track2_id, p.career,
    (select pg_catalog.count(distinct i.term) from public.roadmap_items as i where i.roadmap_id = p.id) as term_count,
    p.import_count, p.total_count
  from page as p
  order by p.import_count desc, p.updated_at desc, p.id asc;
$$;

revoke all privileges on function public.list_public_roadmaps(text, text, text, bool, int, int) from public, anon, authenticated;
grant execute on function public.list_public_roadmaps(text, text, text, bool, int, int) to anon, authenticated;

commit;
