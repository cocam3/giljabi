-- 앱을 거치지 않고 DB에 직접 요청해도 저장 개수와 공개 로드맵 숫자를 도배하지 못하게 한다.
-- 숫자는 학교 규칙이 아니라 저장 공간을 위한 상한이다.
begin;

-- 같은 학생의 동시 요청이 서로의 새 줄을 못 보고 상한을 넘지 않도록 학생별로 차례를 세운다.
-- 한 문장으로 여러 줄을 넣어도 한 번만 세도록 문장 단위 트리거를 쓴다.
create function public.enforce_roadmap_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(o.owner_id::text, 0))
  from (select distinct n.owner_id from inserted as n order by n.owner_id) as o;
  -- 앱의 MAX_ROADMAPS(lib/roadmap/limits.ts)와 같은 값이다.
  if exists (
    select 1 from public.roadmaps as r
    where r.owner_id in (select n.owner_id from inserted as n)
    group by r.owner_id having pg_catalog.count(*) > 20
  ) then
    raise exception 'roadmap limit exceeded' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create function public.enforce_roadmap_item_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(o.owner_id::text, 0))
  from (select distinct n.owner_id from inserted as n order by n.owner_id) as o;
  -- 앱의 상한은 200개다. 저장할 때 새 항목을 먼저 넣고 뺀 항목을 지우므로 잠깐 두 배까지 허용한다.
  if exists (
    select 1 from public.roadmap_items as i
    where i.roadmap_id in (select n.roadmap_id from inserted as n)
    group by i.roadmap_id having pg_catalog.count(*) > 400
  ) then
    raise exception 'roadmap item limit exceeded' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create function public.enforce_non_credit_check_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(o.owner_id::text, 0))
  from (select distinct n.owner_id from inserted as n order by n.owner_id) as o;
  if exists (
    select 1 from public.non_credit_checks as c
    where c.owner_id in (select n.owner_id from inserted as n)
    group by c.owner_id having pg_catalog.count(*) > 100
  ) then
    raise exception 'non credit check limit exceeded' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

-- 항목을 다른 로드맵으로 옮기면 위 상한을 피해 갈 수 있다. 앱은 항목을 옮기지 않는다.
create function public.reject_roadmap_item_move()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'roadmap item cannot move' using errcode = 'check_violation';
end;
$$;

create trigger roadmaps_limit after insert on public.roadmaps
  referencing new table as inserted
  for each statement execute function public.enforce_roadmap_limit();
create trigger roadmap_items_limit after insert on public.roadmap_items
  referencing new table as inserted
  for each statement execute function public.enforce_roadmap_item_limit();
create trigger non_credit_checks_limit after insert on public.non_credit_checks
  referencing new table as inserted
  for each statement execute function public.enforce_non_credit_check_limit();
create trigger roadmap_items_no_move before update of roadmap_id on public.roadmap_items
  for each row when (old.roadmap_id is distinct from new.roadmap_id)
  execute function public.reject_roadmap_item_move();

revoke all privileges on function public.enforce_roadmap_limit() from public, anon, authenticated;
revoke all privileges on function public.enforce_roadmap_item_limit() from public, anon, authenticated;
revoke all privileges on function public.enforce_non_credit_check_limit() from public, anon, authenticated;
revoke all privileges on function public.reject_roadmap_item_move() from public, anon, authenticated;

-- 누가 가져갔거나 신고했는지 남기지 않으려고 사람 대신 로드맵마다 하루(한국 시각) 늘어나는 수를 막는다.
-- 학생에게는 이 열의 쓰기 권한을 주지 않는다 (roadmaps는 열 단위 권한).
alter table public.roadmaps
  add column import_day date,
  add column import_day_count int not null default 0 check (import_day_count >= 0);
alter table public.roadmap_reports
  add column report_day date,
  add column report_day_count int not null default 0 check (report_day_count >= 0);

create or replace function public.record_roadmap_import(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  -- 한 문장으로 더해 동시에 가져가도 횟수가 빠지거나 하루 상한을 넘지 않게 한다.
  update public.roadmaps as r
  set import_count = r.import_count + 1,
    import_day = (pg_catalog.now() at time zone 'Asia/Seoul')::date,
    import_day_count = case
      when r.import_day = (pg_catalog.now() at time zone 'Asia/Seoul')::date then r.import_day_count + 1 else 1 end
  where r.id = p_id and r.is_public = true and r.is_hidden = false
    and r.owner_id is distinct from auth.uid()
    and (r.import_day is distinct from (pg_catalog.now() at time zone 'Asia/Seoul')::date or r.import_day_count < 30);
$$;

create or replace function public.report_public_roadmap(p_id uuid, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.roadmap_reports as reports (roadmap_id, reason, report_day, report_day_count)
  select r.id, p_reason, (pg_catalog.now() at time zone 'Asia/Seoul')::date, 1
  from public.roadmaps as r
  where r.id = p_id and r.is_public = true and r.is_hidden = false
    and p_reason in ('privacy', 'abuse', 'spam', 'other')
  on conflict (roadmap_id, reason) do update
    set report_count = reports.report_count + 1,
      report_day = excluded.report_day,
      report_day_count = case when reports.report_day = excluded.report_day then reports.report_day_count + 1 else 1 end
    where reports.report_day is distinct from excluded.report_day or reports.report_day_count < 10;
$$;

-- 함수를 바꿔도 권한은 유지되지만 이 파일만 보고도 알 수 있게 다시 적는다.
revoke all privileges on function public.record_roadmap_import(uuid) from public, anon, authenticated;
revoke all privileges on function public.report_public_roadmap(uuid, text) from public, anon, authenticated;
grant execute on function public.record_roadmap_import(uuid) to anon, authenticated;
grant execute on function public.report_public_roadmap(uuid, text) to anon, authenticated;

commit;
