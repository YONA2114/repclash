-- Cross-instance atomic multiplayer room & live score sync.
-- Eliminates serverless memory splits and read-modify-write score clobbering.
-- Tables keep RLS enabled with zero direct anon/authenticated table access;
-- server API routes invoke tightly scoped SECURITY DEFINER RPCs.

create table if not exists public.match_rooms (
  code text primary key check (code ~ '^[A-Z0-9]{4,10}$'),
  queue_bucket text,
  is_private boolean not null default false,
  status text not null default 'waiting'
    check (status in ('waiting', 'matched', 'countdown', 'active', 'finished')),
  created_at bigint not null,
  expires_at timestamptz not null default (now() + interval '45 minutes'),
  room_data jsonb not null
);

create index if not exists match_rooms_queue_idx
  on public.match_rooms (queue_bucket, created_at desc)
  where is_private = false and status = 'waiting' and queue_bucket is not null;

create index if not exists match_rooms_expires_idx
  on public.match_rooms (expires_at);

create table if not exists public.match_room_players (
  room_code text not null references public.match_rooms(code) on delete cascade,
  player_id text not null,
  join_order integer not null default 0,
  is_bot boolean not null default false,
  player_data jsonb not null,
  updated_at bigint not null default 0,
  primary key (room_code, player_id)
);

create index if not exists match_room_players_room_idx
  on public.match_room_players (room_code, join_order);

alter table public.match_rooms enable row level security;
alter table public.match_room_players enable row level security;

revoke all on public.match_rooms from anon, authenticated;
revoke all on public.match_room_players from anon, authenticated;

-- Helper: assemble MatchRoom JSON with live players array from match_room_players
create or replace function public.rc_assemble_room(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when r.code is null then null
    else jsonb_set(
      r.room_data,
      '{players}',
      coalesce(
        (
          select jsonb_agg(p.player_data order by p.join_order asc, p.player_id asc)
          from public.match_room_players p
          where p.room_code = r.code
        ),
        '[]'::jsonb
      ),
      true
    )
  end
  from public.match_rooms r
  where r.code = upper(trim(p_code))
    and r.expires_at > now();
$$;

-- Create a new room + initial players, purging a small batch of expired rooms
create or replace function public.rc_room_create(
  p_room jsonb,
  p_queue_bucket text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_room->>'code', '')));
  v_status text := coalesce(p_room->>'status', 'waiting');
  v_is_private boolean := coalesce((p_room->>'isPrivate')::boolean, false);
  v_created_at bigint := coalesce((p_room->>'createdAt')::bigint, (extract(epoch from now()) * 1000)::bigint);
  v_meta jsonb := p_room - 'players';
  v_player jsonb;
  v_idx integer := 0;
begin
  if v_code !~ '^[A-Z0-9]{4,10}$' then
    raise exception 'Invalid room code';
  end if;

  -- Opportunistic TTL cleanup (small index-backed delete)
  delete from public.match_rooms
  where code in (
    select code from public.match_rooms
    where expires_at < now()
    limit 25
  );

  insert into public.match_rooms (code, queue_bucket, is_private, status, created_at, expires_at, room_data)
  values (
    v_code,
    case when v_is_private or v_status <> 'waiting' then null else p_queue_bucket end,
    v_is_private,
    v_status,
    v_created_at,
    now() + interval '45 minutes',
    jsonb_set(v_meta, '{storageBackend}', '"supabase"'::jsonb, true)
  )
  on conflict (code) do update
    set queue_bucket = excluded.queue_bucket,
        is_private = excluded.is_private,
        status = excluded.status,
        created_at = excluded.created_at,
        expires_at = excluded.expires_at,
        room_data = excluded.room_data;

  delete from public.match_room_players where room_code = v_code;

  for v_player in
    select value from jsonb_array_elements(coalesce(p_room->'players', '[]'::jsonb))
  loop
    insert into public.match_room_players (room_code, player_id, join_order, is_bot, player_data, updated_at)
    values (
      v_code,
      v_player->>'playerId',
      v_idx,
      coalesce((v_player->>'isBot')::boolean, false),
      v_player,
      coalesce((v_player->>'lastSeenAt')::bigint, v_created_at)
    )
    on conflict (room_code, player_id) do nothing;
    v_idx := v_idx + 1;
  end loop;

  return public.rc_assemble_room(v_code);
end;
$$;

-- Fetch single live room by code
create or replace function public.rc_room_get(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.rc_assemble_room(upper(trim(p_code)));
$$;

-- List open public waiting rooms for a queue bucket
create or replace function public.rc_room_list_open(
  p_queue_bucket text,
  p_min_created_at bigint
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(public.rc_assemble_room(r.code) order by r.created_at desc),
    '[]'::jsonb
  )
  from (
    select code, created_at
    from public.match_rooms
    where is_private = false
      and status = 'waiting'
      and queue_bucket = p_queue_bucket
      and created_at >= p_min_created_at
      and expires_at > now()
    order by created_at desc
    limit 30
  ) r;
$$;

-- Atomically add a joining player to a waiting room (row-locked, no clobbering)
create or replace function public.rc_room_join_player(
  p_code text,
  p_player jsonb,
  p_max_players integer default 4
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_player_id text := p_player->>'playerId';
  v_status text;
  v_count integer;
  v_next_order integer;
  v_max integer := greatest(2, least(4, coalesce(p_max_players, 4)));
begin
  if v_player_id is null or length(v_player_id) = 0 then
    raise exception 'Missing playerId';
  end if;

  select status into v_status
  from public.match_rooms
  where code = v_code and expires_at > now()
  for update;

  if not found then
    return null;
  end if;

  -- Already in room: return current live room
  if exists (
    select 1 from public.match_room_players
    where room_code = v_code and player_id = v_player_id
  ) then
    return public.rc_assemble_room(v_code);
  end if;

  if v_status <> 'waiting' then
    return jsonb_build_object('error', 'STARTED', 'room', public.rc_assemble_room(v_code));
  end if;

  select count(*), coalesce(max(join_order) + 1, 0)
  into v_count, v_next_order
  from public.match_room_players
  where room_code = v_code;

  if v_count >= v_max then
    return jsonb_build_object('error', 'FULL', 'room', public.rc_assemble_room(v_code));
  end if;

  insert into public.match_room_players (room_code, player_id, join_order, is_bot, player_data, updated_at)
  values (
    v_code,
    v_player_id,
    v_next_order,
    coalesce((p_player->>'isBot')::boolean, false),
    p_player,
    coalesce((p_player->>'lastSeenAt')::bigint, (extract(epoch from now()) * 1000)::bigint)
  );

  update public.match_rooms
  set expires_at = now() + interval '45 minutes'
  where code = v_code;

  return public.rc_assemble_room(v_code);
end;
$$;

-- Atomically patch ONLY one player's live score/reps/pose (zero cross-player clobbering, monotonic counts)
create or replace function public.rc_room_patch_player_state(
  p_code text,
  p_player_id text,
  p_patch jsonb,
  p_now bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_status text;
  v_cur jsonb;
  v_updated_at bigint;
  v_merged jsonb;
  v_old_reps integer;
  v_new_reps integer;
begin
  select status into v_status
  from public.match_rooms
  where code = v_code and expires_at > now();

  if not found then
    return null;
  end if;

  if v_status <> 'finished' then
    select player_data, updated_at into v_cur, v_updated_at
    from public.match_room_players
    where room_code = v_code and player_id = p_player_id
    for update;

    if found then
      v_merged := v_cur;
      v_old_reps := coalesce((v_cur->>'totalReps')::integer, 0);

      -- Monotonic numeric counters prevent stale out-of-order requests from rewinding live scores
      if p_patch ? 'squats' then
        v_merged := jsonb_set(v_merged, '{squats}', to_jsonb(greatest(coalesce((v_cur->>'squats')::integer, 0), greatest(0, least(2000, (p_patch->>'squats')::integer)))));
      end if;
      if p_patch ? 'situps' then
        v_merged := jsonb_set(v_merged, '{situps}', to_jsonb(greatest(coalesce((v_cur->>'situps')::integer, 0), greatest(0, least(2000, (p_patch->>'situps')::integer)))));
      end if;
      if p_patch ? 'pushups' then
        v_merged := jsonb_set(v_merged, '{pushups}', to_jsonb(greatest(coalesce((v_cur->>'pushups')::integer, 0), greatest(0, least(2000, (p_patch->>'pushups')::integer)))));
      end if;
      if p_patch ? 'totalReps' then
        v_new_reps := greatest(v_old_reps, greatest(0, least(4000, (p_patch->>'totalReps')::integer)));
        v_merged := jsonb_set(v_merged, '{totalReps}', to_jsonb(v_new_reps));
        if v_new_reps > v_old_reps then
          v_merged := jsonb_set(v_merged, '{lastRepAt}', to_jsonb(p_now));
        end if;
      end if;
      if p_patch ? 'score' then
        v_merged := jsonb_set(v_merged, '{score}', to_jsonb(greatest(coalesce((v_cur->>'score')::integer, 0), greatest(0, least(1000000, (p_patch->>'score')::integer)))));
      end if;
      if p_patch ? 'perfectReps' then
        v_merged := jsonb_set(v_merged, '{perfectReps}', to_jsonb(greatest(coalesce((v_cur->>'perfectReps')::integer, 0), greatest(0, (p_patch->>'perfectReps')::integer))));
      end if;

      -- Live telemetry fields only apply when not older than the latest persisted update
      if p_now >= v_updated_at then
        if p_patch ? 'combo' then
          v_merged := jsonb_set(v_merged, '{combo}', to_jsonb(greatest(0, (p_patch->>'combo')::integer)));
        end if;
        if p_patch ? 'avgFormPct' then
          v_merged := jsonb_set(v_merged, '{avgFormPct}', to_jsonb(greatest(0, least(100, (p_patch->>'avgFormPct')::integer))));
        end if;
        if p_patch ? 'rpm' then
          v_merged := jsonb_set(v_merged, '{rpm}', to_jsonb(greatest(0, least(240, (p_patch->>'rpm')::integer))));
        end if;
        if p_patch ? 'phase' then
          v_merged := jsonb_set(v_merged, '{phase}', p_patch->'phase');
        end if;
        if p_patch ? 'currentExercise' then
          v_merged := jsonb_set(v_merged, '{currentExercise}', p_patch->'currentExercise');
        end if;
        if p_patch ? 'depthPct' then
          v_merged := jsonb_set(v_merged, '{depthPct}', to_jsonb(greatest(0, least(100, (p_patch->>'depthPct')::integer))));
        end if;
        if p_patch ? 'compactPose' and jsonb_typeof(p_patch->'compactPose') = 'array' and jsonb_array_length(p_patch->'compactPose') <= 32 then
          v_merged := jsonb_set(v_merged, '{compactPose}', p_patch->'compactPose');
        end if;
        if p_patch ? 'source' and (p_patch->>'source' in ('camera', 'demo')) then
          v_merged := jsonb_set(v_merged, '{source}', p_patch->'source');
        end if;
      end if;

      -- Sticky flags: once true, never cleared
      if coalesce((p_patch->>'forfeited')::boolean, false) then
        v_merged := jsonb_set(v_merged, '{forfeited}', 'true'::jsonb);
      end if;
      if coalesce((p_patch->>'failedEndurance')::boolean, false) then
        v_merged := jsonb_set(v_merged, '{failedEndurance}', 'true'::jsonb);
      end if;

      v_merged := jsonb_set(v_merged, '{lastSeenAt}', to_jsonb(greatest(coalesce((v_cur->>'lastSeenAt')::bigint, 0), p_now)));

      update public.match_room_players
      set player_data = v_merged,
          updated_at = greatest(v_updated_at, p_now)
      where room_code = v_code and player_id = p_player_id;
    end if;
  end if;

  return public.rc_assemble_room(v_code);
end;
$$;

-- Atomically update room metadata & bots ONLY (never overwrites human players' live scores)
create or replace function public.rc_room_update_meta(
  p_code text,
  p_meta jsonb,
  p_clear_bucket boolean default false,
  p_bots jsonb default null,
  p_init_exercise text default null,
  p_init_last_rep_at bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_cur_status text;
  v_cur_data jsonb;
  v_next_status text := coalesce(p_meta->>'status', 'waiting');
  v_cur_rank integer;
  v_next_rank integer;
  v_bot jsonb;
  v_next_order integer;
begin
  select status, room_data into v_cur_status, v_cur_data
  from public.match_rooms
  where code = v_code and expires_at > now()
  for update;

  if not found then
    return null;
  end if;

  v_cur_rank := case v_cur_status
    when 'waiting' then 0
    when 'matched' then 1
    when 'countdown' then 2
    when 'active' then 3
    when 'finished' then 4
    else 0
  end;
  v_next_rank := case v_next_status
    when 'waiting' then 0
    when 'matched' then 1
    when 'countdown' then 2
    when 'active' then 3
    when 'finished' then 4
    else 0
  end;

  -- Never rewind status backwards (e.g., finished -> active or active -> countdown)
  if v_next_rank >= v_cur_rank then
    -- Only overwrite category/targetReps/startedAt/endsAt while advancing out of waiting or updating pool before start
    if v_cur_status = 'waiting' or v_next_rank > v_cur_rank or v_next_status = 'waiting' then
      update public.match_rooms
      set status = v_next_status,
          queue_bucket = case
            when p_clear_bucket or v_next_status <> 'waiting' then null
            else queue_bucket
          end,
          expires_at = now() + interval '45 minutes',
          room_data = jsonb_set((p_meta - 'players'), '{storageBackend}', '"supabase"'::jsonb, true)
      where code = v_code;
    else
      update public.match_rooms
      set expires_at = now() + interval '45 minutes'
      where code = v_code;
    end if;
  end if;

  -- When starting countdown from waiting, initialize player exercise & lastRepAt atomically
  if v_cur_status = 'waiting' and v_next_status = 'countdown' and p_init_exercise is not null then
    update public.match_room_players
    set player_data = jsonb_set(
      jsonb_set(player_data, '{currentExercise}', to_jsonb(p_init_exercise), true),
      '{lastRepAt}',
      to_jsonb(coalesce(p_init_last_rep_at, (extract(epoch from now()) * 1000)::bigint)),
      true
    )
    where room_code = v_code;
  end if;

  -- Upsert bot rows only (never touch human player rows!)
  if p_bots is not null and jsonb_typeof(p_bots) = 'array' then
    select coalesce(max(join_order) + 1, 0) into v_next_order
    from public.match_room_players
    where room_code = v_code;

    for v_bot in select value from jsonb_array_elements(p_bots)
    loop
      if coalesce((v_bot->>'isBot')::boolean, false) then
        insert into public.match_room_players (room_code, player_id, join_order, is_bot, player_data, updated_at)
        values (
          v_code,
          v_bot->>'playerId',
          v_next_order,
          true,
          v_bot,
          coalesce((v_bot->>'lastSeenAt')::bigint, (extract(epoch from now()) * 1000)::bigint)
        )
        on conflict (room_code, player_id) do update
          set player_data = excluded.player_data,
              updated_at = excluded.updated_at
          where public.match_room_players.is_bot = true
            and excluded.updated_at >= public.match_room_players.updated_at;
        v_next_order := v_next_order + 1;
      end if;
    end loop;
  end if;

  return public.rc_assemble_room(v_code);
end;
$$;

-- Remove a player from a waiting room (deletes room if empty)
create or replace function public.rc_room_remove_player(
  p_code text,
  p_player_id text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_status text;
  v_remaining integer;
begin
  select status into v_status
  from public.match_rooms
  where code = v_code
  for update;

  if not found then
    return 0;
  end if;

  if v_status <> 'waiting' then
    select count(*) into v_remaining from public.match_room_players where room_code = v_code;
    return v_remaining;
  end if;

  delete from public.match_room_players
  where room_code = v_code and player_id = p_player_id;

  select count(*) into v_remaining from public.match_room_players where room_code = v_code;
  if v_remaining = 0 then
    delete from public.match_rooms where code = v_code;
  elsif v_remaining < 2 then
    update public.match_rooms
    set room_data = jsonb_set(room_data, '{autoStartAt}', 'null'::jsonb, true)
    where code = v_code;
  end if;

  return v_remaining;
end;
$$;

create or replace function public.rc_room_delete(p_code text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.match_rooms where code = upper(trim(p_code));
$$;

grant execute on function public.rc_assemble_room(text) to anon, authenticated;
grant execute on function public.rc_room_create(jsonb, text) to anon, authenticated;
grant execute on function public.rc_room_get(text) to anon, authenticated;
grant execute on function public.rc_room_list_open(text, bigint) to anon, authenticated;
grant execute on function public.rc_room_join_player(text, jsonb, integer) to anon, authenticated;
grant execute on function public.rc_room_patch_player_state(text, text, jsonb, bigint) to anon, authenticated;
grant execute on function public.rc_room_update_meta(text, jsonb, boolean, jsonb, text, bigint) to anon, authenticated;
grant execute on function public.rc_room_remove_player(text, text) to anon, authenticated;
grant execute on function public.rc_room_delete(text) to anon, authenticated;
