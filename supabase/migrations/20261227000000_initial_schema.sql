create extension if not exists pgcrypto;

create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  avatar text not null default '🦊',
  stage integer not null default 0 check (stage between 0 and 5),
  accuracy numeric(5,2) not null default 0 check (accuracy between 0 and 100),
  questions_answered_total integer not null default 0 check (questions_answered_total >= 0),
  questions_correct_total integer not null default 0 check (questions_correct_total between 0 and questions_answered_total),
  practice_minutes integer not null default 0 check (practice_minutes >= 0),
  streak integer not null default 0 check (streak >= 0),
  last_practice_on date,
  stars_total integer not null default 0 check (stars_total >= 0),
  unlocked_avatars text[] not null default array['🦊']::text[],
  unlocked_game_modes text[] not null default array[]::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.item_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  item_id text not null,
  stage integer not null check (stage between 0 and 5),
  review_count integer not null default 0 check (review_count >= 0),
  correct_count integer not null default 0 check (correct_count between 0 and review_count),
  updated_at timestamptz not null default now(),
  unique (child_id, item_id)
);

create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  stage integer not null check (stage between 0 and 5),
  total_questions integer not null check (total_questions > 0),
  correct_answers integer not null check (correct_answers between 0 and total_questions),
  earned_stars integer not null default 0 check (earned_stars >= 0),
  duration_seconds integer not null check (duration_seconds >= 0),
  games text[] not null default array[]::text[],
  played_at timestamptz not null default now()
);

create index if not exists children_owner_id_idx on public.children (owner_id);
create index if not exists item_reviews_child_id_idx on public.item_reviews (child_id);
create index if not exists practice_sessions_child_played_at_idx
  on public.practice_sessions (child_id, played_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists children_set_updated_at on public.children;
create trigger children_set_updated_at
before update on public.children
for each row execute function public.set_updated_at();

drop trigger if exists item_reviews_set_updated_at on public.item_reviews;
create trigger item_reviews_set_updated_at
before update on public.item_reviews
for each row execute function public.set_updated_at();

alter table public.children enable row level security;
alter table public.item_reviews enable row level security;
alter table public.practice_sessions enable row level security;

drop policy if exists "Parents manage their children" on public.children;
create policy "Parents manage their children"
on public.children
for all
to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

drop policy if exists "Parents manage reviews for their children" on public.item_reviews;
create policy "Parents manage reviews for their children"
on public.item_reviews
for all
to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.children c
    where c.id = item_reviews.child_id and c.owner_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.children c
    where c.id = item_reviews.child_id and c.owner_id = (select auth.uid())
  )
);

drop policy if exists "Parents manage sessions for their children" on public.practice_sessions;
create policy "Parents manage sessions for their children"
on public.practice_sessions
for all
to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.children c
    where c.id = practice_sessions.child_id and c.owner_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.children c
    where c.id = practice_sessions.child_id and c.owner_id = (select auth.uid())
  )
);

grant select, insert, update, delete on public.children to authenticated;
grant select, insert, update, delete on public.item_reviews to authenticated;
grant select, insert, update, delete on public.practice_sessions to authenticated;
revoke all on public.children, public.item_reviews, public.practice_sessions from anon, public;
