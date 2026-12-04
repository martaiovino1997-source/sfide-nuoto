-- Sfide Nuoto: estrazione settimanale, conferme, sostituti, tempi.

create table weeks (
  week_start date primary key,
  draw_at timestamptz,
  drawn boolean not null default false
);

create table challenges (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'skipped')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  entered_by uuid references players(id)
);
create unique index challenges_one_per_week on challenges (week_start);

create table slots (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges(id) on delete cascade,
  slot smallint not null check (slot in (1, 2)),
  player_id uuid not null references players(id),
  invited_at timestamptz not null,
  response text not null default 'pending' check (response in ('pending', 'accepted', 'declined', 'expired', 'removed')),
  responded_at timestamptz,
  active boolean not null default true,
  time_cs int check (time_cs between 1 and 59999)
);
create unique index slots_one_active on slots (challenge_id, slot) where active;

create table outbox (
  id bigserial primary key,
  kind text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table weeks enable row level security;
alter table challenges enable row level security;
alter table slots enable row level security;
alter table outbox enable row level security;
revoke all on weeks, challenges, slots, outbox from public, anon, authenticated;

-- Lunedì della settimana di p_ts, in ora italiana.
create function week_start_of(p_ts timestamptz) returns date
language sql stable as $$
  select date_trunc('week', p_ts at time zone 'Europe/Rome')::date;
$$;

-- Un minuto a caso tra le 8:00 e le 21:00 (ora italiana) dei 7 giorni della settimana, non prima di p_now.
create function pick_draw_at(p_week date, p_now timestamptz) returns timestamptz
language sql volatile as $$
  select t from (
    select ((p_week + d) + make_interval(mins => m)) at time zone 'Europe/Rome' as t
    from generate_series(0, 6) d, generate_series(8 * 60, 21 * 60 - 1) m
  ) c
  where t >= p_now
  order by random()
  limit 1;
$$;

-- Estrae un giocatore attivo, pesato: chi non esce da più tempo ha più probabilità.
create function pick_player(p_exclude uuid[], p_now timestamptz) returns uuid
language sql volatile as $$
  select id from (
    select id,
      case when last_drawn_at is null then 10
           else 1 + least(floor(extract(epoch from (p_now - last_drawn_at)) / 86400 / 7), 8)
      end as w
    from players
    where active and not (id = any(coalesce(p_exclude, '{}')))
  ) p
  order by -ln(1 - random()) / w
  limit 1;
$$;

create function nickname_of(p_id uuid) returns text
language sql stable as $$ select nickname from players where id = p_id $$;

create function draw_pair(p_week date, p_now timestamptz) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  a uuid; b uuid; prev uuid[]; v_id uuid;
begin
  a := pick_player('{}', p_now);
  b := pick_player(array[a], p_now);
  if a is null or b is null then return null; end if;

  select array_agg(s.player_id) into prev
  from slots s
  where s.active and s.challenge_id = (select id from challenges order by created_at desc limit 1);

  if prev is not null and a = any(prev) and b = any(prev)
     and (select count(*) from players where active) >= 3 then
    b := pick_player(array[a] || prev, p_now);
  end if;

  insert into challenges(week_start, created_at) values (p_week, p_now) returning id into v_id;
  insert into slots(challenge_id, slot, player_id, invited_at) values (v_id, 1, a, p_now), (v_id, 2, b, p_now);
  update players set last_drawn_at = p_now where id in (a, b);
  insert into outbox(kind, payload) values ('draw', jsonb_build_object(
    'challenge_id', v_id, 'p1', nickname_of(a), 'p2', nickname_of(b)));
  return v_id;
end $$;

create function tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_week date := week_start_of(p_now);
  w weeks;
begin
  perform pg_advisory_xact_lock(4242);

  select * into w from weeks where week_start = v_week;
  if not found then
    insert into weeks(week_start, draw_at) values (v_week, pick_draw_at(v_week, p_now)) returning * into w;
    if w.draw_at is null then
      update weeks set drawn = true where week_start = v_week returning * into w;
    end if;
  end if;

  if not w.drawn and w.draw_at <= p_now then
    update challenges set status = 'skipped' where status = 'pending' and week_start < v_week;
    if (select count(*) from players where active) >= 2 then
      perform draw_pair(v_week, p_now);
    end if;
    update weeks set drawn = true where week_start = v_week;
  end if;
end $$;

-- Sostituisce il giocatore dello slot (che viene disattivato). Se non c'è nessuno da estrarre, la sfida salta.
create function substitute(p_slot_id uuid, p_now timestamptz) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  s slots; v_new uuid; v_exclude uuid[]; v_other uuid;
begin
  update slots set active = false where id = p_slot_id returning * into s;
  select array_agg(player_id) into v_exclude from slots where challenge_id = s.challenge_id;
  v_new := pick_player(v_exclude, p_now);
  if v_new is null then
    update challenges set status = 'skipped' where id = s.challenge_id;
    return;
  end if;
  insert into slots(challenge_id, slot, player_id, invited_at) values (s.challenge_id, s.slot, v_new, p_now);
  update players set last_drawn_at = p_now where id = v_new;
  update challenges set status = 'pending', confirmed_at = null where id = s.challenge_id;
  select player_id into v_other from slots where challenge_id = s.challenge_id and active and slot <> s.slot;
  insert into outbox(kind, payload) values ('substitute', jsonb_build_object(
    'challenge_id', s.challenge_id, 'new', nickname_of(v_new), 'other', nickname_of(v_other)));
end $$;

create function expire_invites(p_now timestamptz) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  for r in
    select s.id from slots s join challenges c on c.id = s.challenge_id
    where s.active and s.response = 'pending' and c.status = 'pending'
      and s.invited_at + interval '48 hours' <= p_now
    order by s.invited_at
  loop
    -- una sostituzione precedente può aver fatto saltare la sfida
    if exists (select 1 from slots s join challenges c on c.id = s.challenge_id
               where s.id = r.id and s.active and c.status = 'pending') then
      update slots set response = 'expired', responded_at = p_now where id = r.id;
      perform substitute(r.id, p_now);
    end if;
  end loop;
end $$;

create or replace function tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_week date := week_start_of(p_now);
  w weeks;
begin
  perform pg_advisory_xact_lock(4242);

  select * into w from weeks where week_start = v_week;
  if not found then
    insert into weeks(week_start, draw_at) values (v_week, pick_draw_at(v_week, p_now)) returning * into w;
    if w.draw_at is null then
      update weeks set drawn = true where week_start = v_week returning * into w;
    end if;
  end if;

  if not w.drawn and w.draw_at <= p_now then
    update challenges set status = 'skipped' where status = 'pending' and week_start < v_week;
    if (select count(*) from players where active) >= 2 then
      perform draw_pair(v_week, p_now);
    end if;
    update weeks set drawn = true where week_start = v_week;
  end if;

  perform expire_invites(p_now);
end $$;

create function respond(p_challenge_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me uuid := require_player(); s slots; c challenges;
begin
  perform pg_advisory_xact_lock(4242);
  select * into s from slots where challenge_id = p_challenge_id and active and player_id = v_me;
  if not found then raise exception 'Non sei tra i convocati'; end if;
  select * into c from challenges where id = p_challenge_id;
  if c.status in ('skipped', 'completed') then raise exception 'La sfida non è più aperta'; end if;
  if s.response <> 'pending' then raise exception 'Hai già risposto'; end if;

  if p_accept then
    update slots set response = 'accepted', responded_at = now() where id = s.id;
    if (select count(*) from slots where challenge_id = c.id and active and response = 'accepted') = 2 then
      update challenges set status = 'confirmed', confirmed_at = now() where id = c.id;
      insert into outbox(kind, payload) values ('confirmed', jsonb_build_object('challenge_id', c.id,
        'p1', (select nickname_of(player_id) from slots where challenge_id = c.id and active and slot = 1),
        'p2', (select nickname_of(player_id) from slots where challenge_id = c.id and active and slot = 2)));
    end if;
  else
    update slots set response = 'declined', responded_at = now() where id = s.id;
    perform substitute(s.id, now());
  end if;
end $$;

create function submit_times(p_challenge_id uuid, p_time1_cs int, p_time2_cs int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me uuid := require_player(); c challenges;
begin
  select * into c from challenges where id = p_challenge_id for update;
  if not found then raise exception 'Sfida non trovata'; end if;
  if c.status not in ('confirmed', 'completed') then raise exception 'La sfida non è ancora confermata'; end if;
  if p_time1_cs is null or p_time2_cs is null
     or p_time1_cs not between 1 and 59999 or p_time2_cs not between 1 and 59999 then
    raise exception 'Tempo non valido';
  end if;
  update slots set time_cs = case slot when 1 then p_time1_cs else p_time2_cs end
  where challenge_id = c.id and active;
  update challenges set status = 'completed', completed_at = now(), entered_by = v_me where id = c.id;
end $$;

create function admin_remove_player(p_admin text, p_player_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  perform require_admin(p_admin);
  perform pg_advisory_xact_lock(4242);
  update players set active = false where id = p_player_id;
  update devices set player_id = null where player_id = p_player_id;
  for r in
    select s.id from slots s join challenges c on c.id = s.challenge_id
    where s.player_id = p_player_id and s.active and c.status in ('pending', 'confirmed')
  loop
    update slots set response = 'removed', responded_at = now() where id = r.id;
    perform substitute(r.id, now());
  end loop;
end $$;

create function admin_draw_now(p_admin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_week date := week_start_of(now());
begin
  perform require_admin(p_admin);
  if exists (select 1 from weeks where week_start = v_week and drawn) then
    raise exception 'Estrazione già fatta questa settimana';
  end if;
  insert into weeks(week_start, draw_at) values (v_week, now())
  on conflict (week_start) do update set draw_at = now();
  perform tick(now());
end $$;

grant execute on function respond(uuid, boolean), submit_times(uuid, int, int),
  admin_remove_player(text, uuid), admin_draw_now(text) to authenticated;

-- Iscrizioni alle notifiche push (lette solo dalla Edge Function con la service role).
create table push_subscriptions (
  endpoint text primary key,
  player_id uuid references players(id),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from public, anon, authenticated;

create function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform require_member();
  insert into push_subscriptions(endpoint, player_id, p256dh, auth)
  values (p_endpoint, my_player_id(), p_p256dh, p_auth)
  on conflict (endpoint) do update set player_id = excluded.player_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

grant execute on function save_push_subscription(text, text, text) to authenticated;
