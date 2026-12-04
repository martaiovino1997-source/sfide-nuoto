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
