-- REPCLASH user profiles, match history, and public leaderboard
-- Strictly scoped with RLS using (select auth.uid()) = user_id

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Athlete',
  avatar_url text,
  avatar_color text not null default '#C8FF00',
  elo integer not null default 1120 check (elo >= 400 and elo <= 4000),
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  coins integer not null default 150 check (coins >= 0),
  streak_days integer not null default 1 check (streak_days >= 0),
  last_active_date text not null,
  streak_claims jsonb not null default '[]'::jsonb,
  streak_cycle_day integer not null default 1 check (streak_cycle_day between 1 and 7),
  selected_theme_id text not null default 'volt',
  unlocked_theme_ids jsonb not null default '["volt"]'::jsonb,
  selected_title_id text not null default 'challenger',
  unlocked_title_ids jsonb not null default '["challenger"]'::jsonb,
  unlocked_badge_ids jsonb not null default '[]'::jsonb,
  sensitivity text not null default 'standard' check (sensitivity in ('strict', 'standard', 'accessible')),
  sound_enabled boolean not null default true,
  stats jsonb not null default '{}'::jsonb,
  daily_date text not null,
  daily_progress jsonb not null default '{}'::jsonb,
  weekly_key text not null,
  weekly_progress jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.match_history (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  played_at bigint NOT NULL,
  category text not null,
  mode text not null,
  opponent_name text not null,
  opponent_is_bot boolean not null default false,
  my_score integer not null default 0,
  opponent_score integer not null default 0,
  squats integer not null default 0,
  situps integer not null default 0,
  avg_form_pct integer not null default 100,
  result text not null check (result in ('WIN', 'LOSS', 'DRAW')),
  elo_delta integer not null default 0,
  coins_earned integer not null default 0,
  xp_earned integer not null default 0,
  source text not null check (source in ('camera', 'demo')),
  primary key (user_id, id)
);

create index if not exists match_history_user_played_idx
  on public.match_history (user_id, played_at desc);

create table if not exists public.leaderboard_entries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  avatar_color text not null default '#C8FF00',
  avatar_url text,
  title text not null default 'Arena Challenger',
  elo integer not null default 1120,
  wins integer not null default 0,
  matches integer not null default 0,
  total_squats integer not null default 0,
  total_situps integer not null default 0,
  total_reps integer not null default 0,
  verified_camera boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists leaderboard_elo_idx
  on public.leaderboard_entries (elo desc, total_reps desc);

alter table public.profiles enable row level security;
alter table public.match_history enable row level security;
alter table public.leaderboard_entries enable row level security;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.match_history to authenticated;
grant select on public.leaderboard_entries to anon, authenticated;
grant insert, update on public.leaderboard_entries to authenticated;

create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "match_history_select_own"
  on public.match_history for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "match_history_insert_own"
  on public.match_history for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "match_history_delete_own"
  on public.match_history for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "leaderboard_public_read"
  on public.leaderboard_entries for select to anon, authenticated
  using (true);

create policy "leaderboard_insert_own"
  on public.leaderboard_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "leaderboard_update_own"
  on public.leaderboard_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
