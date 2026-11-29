begin;

-- 모든 테이블의 수정 시각을 같은 함수로 갱신한다.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 글자 수 제한은 학교 규칙이 아니라 저장 공간을 위한 입력 상한이다.
-- 학교 CSV의 실제 최대 길이는 아직 확인 전이다 (ID 64자, 과목 코드 32자, 항목 이름 100자 등).
create table public.profiles (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_year smallint not null check (entry_year between 1000 and 9999),
  division text not null check (char_length(division) <= 2) check (division in ('주간', '야간')),
  grade smallint not null check (grade between 1 and 4),
  semester smallint not null check (semester in (1, 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id)
);
alter table public.profiles enable row level security;

create table public.roadmaps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) >= 1 and char_length(name) <= 40),
  track1_id text not null check (char_length(track1_id) >= 1 and char_length(track1_id) <= 64),
  track2_id text check (char_length(track2_id) >= 1 and char_length(track2_id) <= 64),
  career text not null default '' check (char_length(career) <= 100),
  show_seasonal bool not null default false,
  -- T-004의 primaryRoadmapId에 해당한다. 사용자당 대표 로드맵은 아래 유니크 인덱스로 하나만 허용한다.
  is_main bool not null default false,
  is_public bool not null default false,
  is_hidden bool not null default false,
  import_count int not null default 0 check (import_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.roadmaps enable row level security;

-- 테이블 단위 쓰기 권한을 회수하고 학생이 입력할 열만 허용한다.
-- owner_id는 INSERT에서 생략하면 default auth.uid()로 채워지고 RLS의 with check로 확인한다.
-- is_hidden·import_count 변경은 T-029·T-034에서 security definer 함수나 서버로 처리한다.
revoke insert, update on table public.roadmaps from anon, authenticated;
grant insert (id, name, track1_id, track2_id, career, show_seasonal, is_main, is_public)
  on table public.roadmaps to authenticated;
grant update (name, track1_id, track2_id, career, show_seasonal, is_main, is_public)
  on table public.roadmaps to authenticated;

create table public.roadmap_items (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  term text not null check (char_length(term) <= 3) check (term ~ '^[1-4]-(1|2|S|W)$'),
  kind text not null check (char_length(kind) <= 15) check (kind in ('course', 'otherCourse', 'extracurricular', 'academic', 'external')),
  course_code text check (char_length(course_code) >= 1 and char_length(course_code) <= 32),
  track_id text check (char_length(track_id) >= 1 and char_length(track_id) <= 64),
  program_id text check (char_length(program_id) >= 1 and char_length(program_id) <= 64),
  md_id text check (char_length(md_id) >= 1 and char_length(md_id) <= 64),
  category text check (char_length(category) <= 4) check (category in ('어학시험', '자격증', '인턴', '대외활동', '기타')),
  -- 모든 종류의 이름을 저장한다. T-004 course의 courseName도 이 name 열로 옮긴다.
  name text not null check (char_length(name) >= 1 and char_length(name) <= 100),
  credits numeric(3,1) check (credits >= 0),
  done bool not null default false,
  memo text not null default '' check (char_length(memo) <= 200),
  position int not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind = 'course' and course_code is not null and track_id is not null)
    or (kind <> 'course' and course_code is null and track_id is null)
  ),
  check (
    (kind in ('course', 'otherCourse') and credits is not null)
    or (kind not in ('course', 'otherCourse') and credits is null)
  ),
  check (kind = 'extracurricular' or program_id is null),
  check (kind = 'academic' or md_id is null),
  check (
    (kind = 'external' and category is not null)
    or (kind <> 'external' and category is null)
  )
);
alter table public.roadmap_items enable row level security;

-- 졸업 후 계획은 공개 로드맵과 별개로 보관한다.
-- T-004처럼 로드맵마다 칩 배열과 500자 글로 이루어진 5칸을 저장한다.
-- 각 칸의 형식 검증은 T-028에서 하며, DB에서는 배열 길이와 전체 바이트 상한을 제한한다.
create table public.five_year_plans (
  roadmap_id uuid primary key references public.roadmaps(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entries jsonb not null check (jsonb_typeof(entries) = 'array' and jsonb_array_length(entries) = 5 and octet_length(entries::text) <= 16000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.five_year_plans enable row level security;

create table public.non_credit_checks (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  requirement_id text not null check (char_length(requirement_id) >= 1 and char_length(requirement_id) <= 64),
  done bool not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, requirement_id)
);
alter table public.non_credit_checks enable row level security;

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- 사용 기록은 자리만 만든다. 접근 정책과 수집 방식은 T-033에서 정한다.
create table public.usage_anon (
  id bigint generated always as identity primary key,
  screen text not null check (char_length(screen) >= 1 and char_length(screen) <= 64),
  hour timestamptz not null check (hour = date_trunc('hour', hour)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.usage_anon enable row level security;

create table public.usage_flows (
  id bigint generated always as identity primary key,
  pseudo_id uuid not null,
  screen text not null check (char_length(screen) >= 1 and char_length(screen) <= 64),
  prev_screen text check (char_length(prev_screen) >= 1 and char_length(prev_screen) <= 64),
  entered_at timestamptz not null,
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.usage_flows enable row level security;

create unique index roadmaps_one_main_per_owner
  on public.roadmaps (owner_id) where is_main = true;
create index roadmaps_owner_id_idx on public.roadmaps (owner_id);
create index roadmap_items_owner_id_idx on public.roadmap_items (owner_id);
create index roadmap_items_roadmap_id_idx on public.roadmap_items (roadmap_id);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger roadmaps_updated_at before update on public.roadmaps
  for each row execute function public.set_updated_at();
create trigger roadmap_items_updated_at before update on public.roadmap_items
  for each row execute function public.set_updated_at();
create trigger five_year_plans_updated_at before update on public.five_year_plans
  for each row execute function public.set_updated_at();
create trigger non_credit_checks_updated_at before update on public.non_credit_checks
  for each row execute function public.set_updated_at();
create trigger admins_updated_at before update on public.admins
  for each row execute function public.set_updated_at();
create trigger usage_anon_updated_at before update on public.usage_anon
  for each row execute function public.set_updated_at();
create trigger usage_flows_updated_at before update on public.usage_flows
  for each row execute function public.set_updated_at();

create policy profiles_select on public.profiles
  for select to authenticated using (owner_id = (select auth.uid()));
create policy profiles_insert on public.profiles
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy profiles_update on public.profiles
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy profiles_delete on public.profiles
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy roadmaps_select on public.roadmaps
  for select to authenticated using (owner_id = (select auth.uid()));
create policy roadmaps_insert on public.roadmaps
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy roadmaps_update on public.roadmaps
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy roadmaps_delete on public.roadmaps
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy roadmap_items_select on public.roadmap_items
  for select to authenticated using (owner_id = (select auth.uid()));
create policy roadmap_items_insert on public.roadmap_items
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.roadmaps r
      where r.id = roadmap_id and r.owner_id = (select auth.uid())
    )
  );
create policy roadmap_items_update on public.roadmap_items
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.roadmaps r
      where r.id = roadmap_id and r.owner_id = (select auth.uid())
    )
  );
create policy roadmap_items_delete on public.roadmap_items
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy five_year_plans_select on public.five_year_plans
  for select to authenticated using (owner_id = (select auth.uid()));
create policy five_year_plans_insert on public.five_year_plans
  for insert to authenticated with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.roadmaps r
      where r.id = roadmap_id and r.owner_id = (select auth.uid())
    )
  );
create policy five_year_plans_update on public.five_year_plans
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.roadmaps r
      where r.id = roadmap_id and r.owner_id = (select auth.uid())
    )
  );
create policy five_year_plans_delete on public.five_year_plans
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy non_credit_checks_select on public.non_credit_checks
  for select to authenticated using (owner_id = (select auth.uid()));
create policy non_credit_checks_insert on public.non_credit_checks
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy non_credit_checks_update on public.non_credit_checks
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy non_credit_checks_delete on public.non_credit_checks
  for delete to authenticated using (owner_id = (select auth.uid()));

-- 관리자도 이 단계에서는 자기 관리자 여부만 확인한다.
create policy admins_select on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

commit;
