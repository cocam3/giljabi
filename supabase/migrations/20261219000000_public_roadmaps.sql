-- RLS는 행 단위라 공개 행을 열면 로드맵 이름과 메모 같은 비공개 열도 함께 읽힌다.
-- 기존 RLS 정책은 그대로 두고 공개할 열만 고르는 함수로 다른 학생에게 보여 준다.
begin;

-- 예시 여부는 학생이 쓰는 열 단위 권한에 추가하지 않는다.
alter table public.roadmaps add column is_example bool not null default false;

-- 가져간 수나 관리자 표시가 바뀌어도 학생의 수정 시각과 목록 순서는 유지한다.
drop trigger roadmaps_updated_at on public.roadmaps;
create trigger roadmaps_updated_at
  before update of name, track1_id, track2_id, career, show_seasonal, is_main, is_public
  on public.roadmaps
  for each row execute function public.set_updated_at();

-- 신고한 사람이나 글은 남기지 않고 이유별 횟수만 보관한다.
create table public.roadmap_reports (
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  reason text not null check (char_length(reason) >= 1 and char_length(reason) <= 7)
    check (reason in ('privacy', 'abuse', 'spam', 'other')),
  report_count int not null default 1 check (report_count >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (roadmap_id, reason)
);
alter table public.roadmap_reports enable row level security;

-- Supabase가 새 테이블에 주는 기본 권한도 회수한다. 직접 접근 정책은 만들지 않는다.
revoke all privileges on table public.roadmap_reports from public, anon, authenticated;
create trigger roadmap_reports_updated_at before update on public.roadmap_reports
  for each row execute function public.set_updated_at();

create function public.list_public_roadmaps(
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
    select r.id, r.is_example, r.track1_id, r.track2_id, r.career,
      terms.term_count, r.import_count, r.updated_at
    from public.roadmaps as r
    cross join lateral (
      select pg_catalog.count(distinct i.term) as term_count
      from public.roadmap_items as i
      where i.roadmap_id = r.id
    ) as terms
    where r.is_public = true and r.is_hidden = false and terms.term_count > 0
      and (nullif(p_track_a, '') is null or r.track1_id = p_track_a or r.track2_id = p_track_a)
      and (nullif(p_track_b, '') is null or r.track1_id = p_track_b or r.track2_id = p_track_b)
      and (nullif(p_career, '') is null
        or pg_catalog.strpos(pg_catalog.lower(r.career), pg_catalog.lower(p_career)) > 0)
      and (p_example is null or r.is_example = p_example)
  )
  -- 전체 수는 페이지를 자르기 전에 센다. 수정 시각은 정렬에만 쓰고 돌려주지 않는다.
  select f.id, f.is_example, f.track1_id, f.track2_id, f.career,
    f.term_count, f.import_count, pg_catalog.count(*) over () as total_count
  from filtered as f
  order by f.import_count desc, f.updated_at desc, f.id asc
  limit greatest(1, least(coalesce(p_limit, 20), 50))
  offset greatest(0, least(coalesce(p_offset, 0), 10000));
$$;

create function public.get_public_roadmap(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'id', r.id,
    'is_example', r.is_example,
    'track1_id', r.track1_id,
    'track2_id', r.track2_id,
    'career', r.career,
    'term_count', contents.term_count,
    'import_count', r.import_count,
    'show_seasonal', r.show_seasonal,
    'items', contents.items
  )
  from public.roadmaps as r
  cross join lateral (
    select pg_catalog.count(distinct i.term) as term_count,
      pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'term', i.term,
        'kind', i.kind,
        'name', i.name,
        'course_code', i.course_code,
        'track_id', i.track_id,
        'program_id', i.program_id,
        'md_id', i.md_id,
        'category', i.category
      ) order by i.position, i.id) as items
    from public.roadmap_items as i
    where i.roadmap_id = r.id
  ) as contents
  -- 대상이 없으면 SQL 함수는 null을 돌려준다. 공개할 수 없는 이유는 구분하지 않는다.
  where r.id = p_id and r.is_public = true and r.is_hidden = false
    and contents.term_count > 0;
$$;

create function public.record_roadmap_import(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  -- 한 문장으로 더해 동시에 가져가도 횟수가 빠지지 않게 한다.
  update public.roadmaps as r
  set import_count = r.import_count + 1
  where r.id = p_id and r.is_public = true and r.is_hidden = false
    and r.owner_id is distinct from auth.uid();
$$;

create function public.report_public_roadmap(p_id uuid, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.roadmap_reports as reports (roadmap_id, reason)
  select r.id, p_reason
  from public.roadmaps as r
  where r.id = p_id and r.is_public = true and r.is_hidden = false
    and p_reason in ('privacy', 'abuse', 'spam', 'other')
  on conflict (roadmap_id, reason) do update
    set report_count = reports.report_count + 1;
$$;

-- 새 함수의 기본 실행 권한을 회수한 뒤 학생용 두 역할에만 다시 준다.
revoke all privileges on function public.list_public_roadmaps(text, text, text, bool, int, int) from public, anon, authenticated;
revoke all privileges on function public.get_public_roadmap(uuid) from public, anon, authenticated;
revoke all privileges on function public.record_roadmap_import(uuid) from public, anon, authenticated;
revoke all privileges on function public.report_public_roadmap(uuid, text) from public, anon, authenticated;

grant execute on function public.list_public_roadmaps(text, text, text, bool, int, int) to anon, authenticated;
grant execute on function public.get_public_roadmap(uuid) to anon, authenticated;
grant execute on function public.record_roadmap_import(uuid) to anon, authenticated;
grant execute on function public.report_public_roadmap(uuid, text) to anon, authenticated;

commit;
