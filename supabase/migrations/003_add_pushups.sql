-- Add push-up tracking columns to match_history and leaderboard_entries.
-- Non-breaking: integer NOT NULL DEFAULT 0 is metadata-only in Postgres 11+.

alter table public.match_history
  add column if not exists pushups integer not null default 0 check (pushups >= 0);

alter table public.leaderboard_entries
  add column if not exists total_pushups integer not null default 0 check (total_pushups >= 0);
