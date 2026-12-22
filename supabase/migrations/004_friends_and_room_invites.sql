-- Friends system, friend codes, and live multiplayer room invites (up to 4 players)
-- Strictly protected with RLS using (select auth.uid()).

alter table public.leaderboard_entries
  add column if not exists friend_code text;

update public.leaderboard_entries
  set friend_code = 'RC-' || upper(substr(replace(user_id::text, '-', ''), 1, 8))
  where friend_code is null;

create unique index if not exists leaderboard_friend_code_uidx
  on public.leaderboard_entries (friend_code);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_uniq
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_idx
  on public.friendships (requester_id, status);

create index if not exists friendships_addressee_idx
  on public.friendships (addressee_id, status);

create table if not exists public.room_invites (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  from_user_id uuid not null references auth.users(id) on delete cascade,
  to_user_id uuid not null references auth.users(id) on delete cascade,
  category_label text not null default 'Random Pool',
  mode text not null default 'blitz',
  max_players integer not null default 4 check (max_players between 2 and 4),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '20 minutes'),
  check (from_user_id <> to_user_id)
);

create index if not exists room_invites_to_idx
  on public.room_invites (to_user_id, status, expires_at desc);

alter table public.friendships enable row level security;
alter table public.room_invites enable row level security;

grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert, update, delete on public.room_invites to authenticated;

create policy "friendships_select_participant"
  on public.friendships for select to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = addressee_id);

create policy "friendships_insert_requester"
  on public.friendships for insert to authenticated
  with check ((select auth.uid()) = requester_id and status = 'pending');

create policy "friendships_update_addressee"
  on public.friendships for update to authenticated
  using ((select auth.uid()) = addressee_id)
  with check ((select auth.uid()) = addressee_id);

create policy "friendships_delete_participant"
  on public.friendships for delete to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = addressee_id);

create policy "room_invites_select_participant"
  on public.room_invites for select to authenticated
  using ((select auth.uid()) = to_user_id or (select auth.uid()) = from_user_id);

create policy "room_invites_insert_sender"
  on public.room_invites for insert to authenticated
  with check ((select auth.uid()) = from_user_id);

create policy "room_invites_update_recipient"
  on public.room_invites for update to authenticated
  using ((select auth.uid()) = to_user_id)
  with check ((select auth.uid()) = to_user_id);

create policy "room_invites_delete_participant"
  on public.room_invites for delete to authenticated
  using ((select auth.uid()) = from_user_id or (select auth.uid()) = to_user_id);
