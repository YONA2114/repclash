-- Database indexes for query performance & foreign key coverage,
-- plus signed webhook delivery event audit log (strictly RLS-locked).

create index if not exists leaderboard_elo_reps_updated_idx
  on public.leaderboard_entries (elo desc, total_reps desc, updated_at asc);

create index if not exists room_invites_from_user_idx
  on public.room_invites (from_user_id);

create index if not exists notification_logs_kind_status_created_idx
  on public.notification_logs (kind, status, created_at desc);

create index if not exists profiles_email_reminders_idx
  on public.profiles (last_active_date, last_daily_email_date)
  where email_notifications_enabled = true and email is not null;

-- Signed webhook event log (Svix/Resend idempotency & audit trail)
create table if not exists public.webhook_events (
  svix_id text primary key,
  provider text not null default 'resend',
  event_type text not null,
  recipient text,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);

create index if not exists webhook_events_received_idx
  on public.webhook_events (received_at desc);

alter table public.webhook_events enable row level security;
revoke all on public.webhook_events from anon, authenticated;
