-- 1. Add private email + notification preference columns to public.profiles (never exposed on leaderboard_entries)
alter table public.profiles
  add column if not exists email text,
  add column if not exists email_notifications_enabled boolean not null default true,
  add column if not exists notify_streak_risk boolean not null default true,
  add column if not exists notify_daily_events boolean not null default true,
  add column if not exists notify_missed_points boolean not null default true,
  add column if not exists last_daily_email_date text;

alter table public.profiles alter column elo set default 1000;
alter table public.profiles alter column coins set default 0;
alter table public.profiles alter column streak_days set default 0;
alter table public.leaderboard_entries alter column elo set default 1000;

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('streak_risk', 'daily_event', 'missed_points', 'test')),
  date_key text not null,
  subject text not null,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  provider_id text,
  created_at timestamptz not null default now()
);

create index if not exists notification_logs_user_date_idx
  on public.notification_logs (user_id, date_key desc);

alter table public.notification_logs enable row level security;
grant select, insert on public.notification_logs to authenticated;

create policy "notification_logs_select_own"
  on public.notification_logs for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "notification_logs_insert_own"
  on public.notification_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
