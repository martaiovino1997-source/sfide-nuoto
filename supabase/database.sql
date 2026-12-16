-- Sfide Nuoto: TUTTO il database in un colpo solo (0001 + 0002 + 0003 + 0005 + 0006).
-- Supabase → SQL Editor → New query → incolla tutto → Run. Se qualcosa va storto non viene salvato niente.
begin;

-- ===== 0001_schema.sql =====
-- Sfide Nuoto: schema di base, accesso con codice squadra, profili.
-- Tutte le scritture passano da funzioni security definer: i client non scrivono mai direttamente nelle tabelle.

create extension if not exists pgcrypto with schema extensions;

create table settings (
  id int primary key default 1 check (id = 1),
  team_code_hash text not null,
  admin_code_hash text not null
);

create table players (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  photo_path text not null,
  active boolean not null default true,
  last_drawn_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index players_nickname_unique on players (lower(btrim(nickname))) where active;

create table devices (
  auth_uid uuid primary key,
  player_id uuid references players(id),
  joined_at timestamptz not null default now()
);

alter table settings enable row level security;
alter table players enable row level security;
alter table devices enable row level security;

revoke all on settings, players, devices from public, anon, authenticated;

-- Supabase concede EXECUTE a tutti sulle nuove funzioni: le togliamo e le ridiamo solo dove serve.
-- (la prima riga toglie il default globale di Postgres, la seconda quello di Supabase sullo schema public)
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create function is_member() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from devices where auth_uid = auth.uid());
$$;

create function require_member() returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null or not is_member() then
    raise exception 'Codice squadra richiesto';
  end if;
end $$;

create function my_player_id() returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select d.player_id from devices d join players p on p.id = d.player_id
  where d.auth_uid = auth.uid() and p.active;
$$;

create function require_player() returns uuid
language plpgsql stable security definer set search_path = public, extensions as $$
declare v uuid;
begin
  perform require_member();
  v := my_player_id();
  if v is null then raise exception 'Crea prima il tuo profilo'; end if;
  return v;
end $$;

create function clean_nickname(p_nickname text) returns text
language plpgsql immutable as $$
declare v text := btrim(coalesce(p_nickname, ''));
begin
  if char_length(v) < 2 or char_length(v) > 20 then
    raise exception 'Il nickname deve avere da 2 a 20 caratteri';
  end if;
  return v;
end $$;

create function join_team(p_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from settings where team_code_hash = crypt(upper(btrim(p_code)), team_code_hash)) then
    return false;
  end if;
  insert into devices(auth_uid) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

create function create_player(p_nickname text, p_photo_path text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform require_member();
  begin
    insert into players(nickname, photo_path) values (clean_nickname(p_nickname), p_photo_path) returning id into v_id;
  exception when unique_violation then
    raise exception 'Nickname già usato';
  end;
  update devices set player_id = v_id where auth_uid = auth.uid();
  return v_id;
end $$;

create function claim_player(p_player_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform require_member();
  if not exists (select 1 from players where id = p_player_id and active) then
    raise exception 'Compagno non trovato';
  end if;
  update devices set player_id = p_player_id where auth_uid = auth.uid();
end $$;

create function update_profile(p_nickname text, p_photo_path text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid := require_player();
begin
  begin
    update players set nickname = clean_nickname(p_nickname), photo_path = coalesce(p_photo_path, photo_path)
    where id = v_id;
  exception when unique_violation then
    raise exception 'Nickname già usato';
  end;
end $$;

create function admin_check(p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from settings where admin_code_hash = crypt(coalesce(p_code, ''), admin_code_hash));
$$;

create function require_admin(p_code text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not admin_check(p_code) then raise exception 'Codice admin non valido'; end if;
end $$;

create function admin_set_team_code(p_admin text, p_new text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform require_admin(p_admin);
  if char_length(btrim(coalesce(p_new, ''))) < 4 then
    raise exception 'Il codice squadra deve avere almeno 4 caratteri';
  end if;
  update settings set team_code_hash = crypt(upper(btrim(p_new)), gen_salt('bf'));
end $$;

create policy players_read on players for select to authenticated using (active and is_member());
grant select on players to authenticated;

grant execute on function is_member(), my_player_id(), join_team(text), create_player(text, text),
  claim_player(uuid), update_profile(text, text), admin_check(text), admin_set_team_code(text, text)
  to authenticated;

-- ===== 0002_game.sql =====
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
    -- con meno di 2 compagni si aspetta: l'estrazione parte al primo tick in cui sono almeno 2
    if (select count(*) from players where active) >= 2 then
      update challenges set status = 'skipped' where status = 'pending' and week_start < v_week;
      perform draw_pair(v_week, p_now);
      update weeks set drawn = true where week_start = v_week;
    end if;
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
  if exists (select 1 from challenges where week_start = v_week) then
    raise exception 'Estrazione già fatta questa settimana';
  end if;
  if (select count(*) from players where active) < 2 then
    raise exception 'Servono almeno 2 compagni in squadra';
  end if;
  insert into weeks(week_start, draw_at) values (v_week, now())
  on conflict (week_start) do update set draw_at = now(), drawn = false;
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

-- ===== 0003_views.sql =====
-- Sfide Nuoto: classifiche e archivio.
-- Le viste girano con i permessi del proprietario e filtrano con is_member(): chi non ha il codice squadra non vede nulla.

create view race_results as
select c.id as challenge_id, s.player_id, s.time_cs,
       o.time_cs as opp_time_cs,
       case when s.time_cs < o.time_cs then 'W' when s.time_cs = o.time_cs then 'D' else 'L' end as outcome
from challenges c
join slots s on s.challenge_id = c.id and s.active
join slots o on o.challenge_id = c.id and o.active and o.slot <> s.slot
where c.status = 'completed' and s.time_cs is not null and o.time_cs is not null;

revoke all on race_results from public, anon, authenticated;

create view standings_points as
with agg as (
  select p.id as player_id, p.nickname, p.photo_path,
         count(r.challenge_id)::int as played,
         count(*) filter (where r.outcome = 'W')::int as wins,
         count(*) filter (where r.outcome = 'D')::int as draws,
         count(*) filter (where r.outcome = 'L')::int as losses,
         min(r.time_cs) as best_cs
  from players p
  left join race_results r on r.player_id = p.id
  where p.active and is_member()
  group by p.id
)
select player_id, nickname, photo_path, played, wins, draws, losses,
       (wins * 3 + draws)::int as points, best_cs,
       (rank() over (order by wins * 3 + draws desc, wins desc, best_cs asc nulls last))::int as rank
from agg;

create view standings_fastest as
select p.id as player_id, p.nickname, p.photo_path, b.best_cs,
       case when b.best_cs is null then null
            else (rank() over (order by b.best_cs asc nulls last))::int end as rank
from players p
left join (select player_id, min(time_cs) as best_cs from race_results group by player_id) b on b.player_id = p.id
where p.active and is_member()
order by b.best_cs asc nulls last, p.nickname;

create view challenge_feed as
select c.id, c.week_start, c.status, c.created_at, c.confirmed_at, c.completed_at,
       eb.nickname as entered_by_nickname,
       s1.id as p1_slot_id, s1.player_id as p1_id, p1.nickname as p1_nickname, p1.photo_path as p1_photo,
       s1.response as p1_response, s1.time_cs as p1_time_cs,
       s2.id as p2_slot_id, s2.player_id as p2_id, p2.nickname as p2_nickname, p2.photo_path as p2_photo,
       s2.response as p2_response, s2.time_cs as p2_time_cs
from challenges c
left join slots s1 on s1.challenge_id = c.id and s1.active and s1.slot = 1
left join slots s2 on s2.challenge_id = c.id and s2.active and s2.slot = 2
left join players p1 on p1.id = s1.player_id
left join players p2 on p2.id = s2.player_id
left join players eb on eb.id = c.entered_by
where is_member()
order by c.created_at desc;

revoke all on standings_points, standings_fastest, challenge_feed from public, anon;
grant select on standings_points, standings_fastest, challenge_feed to authenticated;

-- ===== 0005_levels_bets.sql =====
-- Sfide Nuoto: livelli ferroviari, abbinamento per livello, bonus, bracciate e scommesse.
-- Livelli: 0 = 104, 1 = Regionale, 2 = Intercity, 3 = Freccia Rossa.

-- ===== Bracciate (tabelle) =====

create table coin_ledger (
  id bigserial primary key,
  player_id uuid not null references players(id),
  amount int not null,
  reason text not null check (reason in ('start', 'weekly', 'bet', 'payout', 'refund')),
  challenge_id uuid references challenges(id),
  created_at timestamptz not null default now()
);
create index coin_ledger_player on coin_ledger (player_id);
create index coin_ledger_challenge on coin_ledger (challenge_id);

create table bets (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges(id),
  bettor_id uuid not null references players(id),
  on_player_id uuid not null references players(id),
  amount int not null check (amount > 0),
  status text not null default 'open' check (status in ('open', 'won', 'lost', 'void', 'refunded')),
  payout int,
  created_at timestamptz not null default now()
);
create unique index bets_one_per_challenge on bets (challenge_id, bettor_id) where status <> 'refunded';

alter table coin_ledger enable row level security;
alter table bets enable row level security;
revoke all on coin_ledger, bets from public, anon, authenticated;
revoke all on sequence coin_ledger_id_seq from public, anon, authenticated;

-- Chi ha già un profilo riceve le bracciate iniziali.
insert into coin_ledger(player_id, amount, reason) select id, 100, 'start' from players;

-- ===== Livelli =====

alter table players add column level smallint not null default 1 check (level between 0 and 3);
alter table slots add column level smallint;

create function slots_set_level() returns trigger
language plpgsql as $$
begin
  if new.level is null then
    select level into new.level from players where id = new.player_id;
  end if;
  return new;
end $$;
create trigger slots_level before insert on slots for each row execute function slots_set_level();

create function check_level(p_level smallint) returns smallint
language plpgsql immutable as $$
begin
  if p_level is null or p_level not between 0 and 3 then raise exception 'Livello non valido'; end if;
  return p_level;
end $$;

drop function create_player(text, text);
create function create_player(p_nickname text, p_photo_path text, p_level smallint) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform require_member();
  -- Un telefono, un profilo: così nessuno crea profili extra per avere bracciate in più.
  if my_player_id() is not null then raise exception 'Hai già un profilo'; end if;
  begin
    insert into players(nickname, photo_path, level)
    values (clean_nickname(p_nickname), p_photo_path, check_level(p_level)) returning id into v_id;
  exception when unique_violation then
    raise exception 'Nickname già usato';
  end;
  update devices set player_id = v_id where auth_uid = auth.uid();
  insert into coin_ledger(player_id, amount, reason) values (v_id, 100, 'start');
  return v_id;
end $$;

create function admin_set_level(p_admin text, p_player_id uuid, p_level smallint) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform require_admin(p_admin);
  update players set level = check_level(p_level) where id = p_player_id;
end $$;

grant execute on function create_player(text, text, smallint), admin_set_level(text, uuid, smallint) to authenticated;

-- ===== Abbinamento per livello =====

-- Fattore per distanza di livello: 0 → 4, 1 → 2, 2 → 0,5, 3 → 0,25.
create function level_factor(p_a smallint, p_b smallint) returns numeric
language sql immutable as $$
  select (array[4, 2, 0.5, 0.25])[abs(p_a - p_b) + 1]::numeric;
$$;

drop function pick_player(uuid[], timestamptz);
create function pick_player(p_exclude uuid[], p_now timestamptz, p_ref uuid default null) returns uuid
language sql volatile as $$
  select id from (
    select p.id,
      (case when p.last_drawn_at is null then 10
            else 1 + least(floor(extract(epoch from (p_now - p.last_drawn_at)) / 86400 / 7), 8)
       end)
      * coalesce(level_factor(p.level, (select level from players where id = p_ref)), 1) as w
    from players p
    where p.active and not (p.id = any(coalesce(p_exclude, '{}')))
  ) c
  order by -ln(1 - random()) / w
  limit 1;
$$;

-- ===== Classifiche con bonus =====

drop view standings_points, standings_fastest, race_results, challenge_feed;

create view race_results as
select c.id as challenge_id, s.player_id, s.time_cs, s.level,
       o.time_cs as opp_time_cs, o.level as opp_level,
       case when s.time_cs < o.time_cs then 'W' when s.time_cs = o.time_cs then 'D' else 'L' end as outcome,
       case when s.time_cs < o.time_cs then 3 + greatest(coalesce(o.level, 1) - coalesce(s.level, 1), 0)
            when s.time_cs = o.time_cs then 1 else 0 end as points
from challenges c
join slots s on s.challenge_id = c.id and s.active
join slots o on o.challenge_id = c.id and o.active and o.slot <> s.slot
where c.status = 'completed' and s.time_cs is not null and o.time_cs is not null;

create view standings_points as
with agg as (
  select p.id as player_id, p.nickname, p.photo_path, p.level,
         count(r.challenge_id)::int as played,
         count(*) filter (where r.outcome = 'W')::int as wins,
         count(*) filter (where r.outcome = 'D')::int as draws,
         count(*) filter (where r.outcome = 'L')::int as losses,
         coalesce(sum(r.points), 0)::int as points,
         min(r.time_cs) as best_cs
  from players p
  left join race_results r on r.player_id = p.id
  where p.active and is_member()
  group by p.id
)
select player_id, nickname, photo_path, level, played, wins, draws, losses, points, best_cs,
       (rank() over (order by points desc, wins desc, best_cs asc nulls last))::int as rank
from agg;

create view standings_fastest as
select p.id as player_id, p.nickname, p.photo_path, p.level, b.best_cs,
       case when b.best_cs is null then null
            else (rank() over (order by b.best_cs asc nulls last))::int end as rank
from players p
left join (select player_id, min(time_cs) as best_cs from race_results group by player_id) b on b.player_id = p.id
where p.active and is_member()
order by b.best_cs asc nulls last, p.nickname;

create view challenge_feed as
select c.id, c.week_start, c.status, c.created_at, c.confirmed_at, c.completed_at,
       eb.nickname as entered_by_nickname,
       s1.id as p1_slot_id, s1.player_id as p1_id, p1.nickname as p1_nickname, p1.photo_path as p1_photo,
       s1.response as p1_response, s1.time_cs as p1_time_cs, s1.level as p1_level,
       s2.id as p2_slot_id, s2.player_id as p2_id, p2.nickname as p2_nickname, p2.photo_path as p2_photo,
       s2.response as p2_response, s2.time_cs as p2_time_cs, s2.level as p2_level
from challenges c
left join slots s1 on s1.challenge_id = c.id and s1.active and s1.slot = 1
left join slots s2 on s2.challenge_id = c.id and s2.active and s2.slot = 2
left join players p1 on p1.id = s1.player_id
left join players p2 on p2.id = s2.player_id
left join players eb on eb.id = c.entered_by
where is_member()
order by c.created_at desc;

revoke all on race_results from public, anon, authenticated;
revoke all on standings_points, standings_fastest, challenge_feed from public, anon, authenticated;
grant select on standings_points, standings_fastest, challenge_feed to authenticated;

-- ===== Estrazione e sostituti con il livello =====

create or replace function draw_pair(p_week date, p_now timestamptz) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  a uuid; b uuid; prev uuid[]; v_id uuid;
begin
  a := pick_player('{}', p_now);
  b := pick_player(array[a], p_now, a);
  if a is null or b is null then return null; end if;

  select array_agg(s.player_id) into prev
  from slots s
  where s.active and s.challenge_id = (select id from challenges order by created_at desc limit 1);

  if prev is not null and a = any(prev) and b = any(prev)
     and (select count(*) from players where active) >= 3 then
    b := pick_player(array[a] || prev, p_now, a);
  end if;

  insert into coin_ledger(player_id, amount, reason) select id, 10, 'weekly' from players where active;
  insert into challenges(week_start, created_at) values (p_week, p_now) returning id into v_id;
  insert into slots(challenge_id, slot, player_id, invited_at) values (v_id, 1, a, p_now), (v_id, 2, b, p_now);
  update players set last_drawn_at = p_now where id in (a, b);
  insert into outbox(kind, payload) values ('draw', jsonb_build_object(
    'challenge_id', v_id, 'p1', nickname_of(a), 'p2', nickname_of(b)));
  return v_id;
end $$;

create or replace function substitute(p_slot_id uuid, p_now timestamptz) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  s slots; v_new uuid; v_exclude uuid[]; v_other uuid;
begin
  update slots set active = false where id = p_slot_id returning * into s;
  select player_id into v_other from slots where challenge_id = s.challenge_id and active and slot <> s.slot;
  select array_agg(player_id) into v_exclude from slots where challenge_id = s.challenge_id;
  v_new := pick_player(v_exclude, p_now, v_other);
  perform refund_bets(s.challenge_id, s.player_id, null);
  if v_new is null then
    update challenges set status = 'skipped' where id = s.challenge_id;
    perform refund_bets(s.challenge_id, null, null);
    return;
  end if;
  perform refund_bets(s.challenge_id, null, v_new);
  insert into slots(challenge_id, slot, player_id, invited_at) values (s.challenge_id, s.slot, v_new, p_now);
  update players set last_drawn_at = p_now where id = v_new;
  update challenges set status = 'pending', confirmed_at = null where id = s.challenge_id;
  insert into outbox(kind, payload) values ('substitute', jsonb_build_object(
    'challenge_id', s.challenge_id, 'new', nickname_of(v_new), 'other', nickname_of(v_other)));
end $$;

-- ===== Scommesse =====

create function coins_of(p_player uuid) returns int
language sql stable as $$
  select coalesce(sum(amount), 0)::int from coin_ledger where player_id = p_player;
$$;

-- Rimborsa le puntate aperte di una sfida (tutte, o solo quelle su un giocatore, o solo quelle di un giocatore).
create function refund_bets(p_challenge uuid, p_on_player uuid, p_bettor uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  with r as (
    update bets set status = 'refunded', payout = amount
    where status = 'open'
      and (p_challenge is null or challenge_id = p_challenge)
      and (p_on_player is null or on_player_id = p_on_player)
      and (p_bettor is null or bettor_id = p_bettor)
    returning bettor_id, amount, challenge_id
  )
  insert into coin_ledger(player_id, amount, reason, challenge_id)
  select bettor_id, amount, 'refund', challenge_id from r;
end $$;

-- Liquida (o ri-liquida dopo una correzione) le puntate di una sfida.
create function settle_bets(p_challenge uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  c challenges; t1 int; t2 int; p1 uuid; p2 uuid; v_winner uuid; v_pool bigint; v_wsum bigint;
begin
  delete from coin_ledger where challenge_id = p_challenge and reason = 'payout';
  update bets set status = 'open', payout = null where challenge_id = p_challenge and status in ('won', 'lost', 'void');

  select * into c from challenges where id = p_challenge;
  if c.status <> 'completed' then return; end if;
  select player_id, time_cs into p1, t1 from slots where challenge_id = p_challenge and active and slot = 1;
  select player_id, time_cs into p2, t2 from slots where challenge_id = p_challenge and active and slot = 2;
  if t1 is null or t2 is null then return; end if;

  if t1 = t2 then
    update bets set status = 'void', payout = amount where challenge_id = p_challenge and status = 'open';
  else
    v_winner := case when t1 < t2 then p1 else p2 end;
    select coalesce(sum(amount) filter (where on_player_id <> v_winner), 0),
           coalesce(sum(amount) filter (where on_player_id = v_winner), 0)
      into v_pool, v_wsum
    from bets where challenge_id = p_challenge and status = 'open';
    update bets set status = 'lost', payout = 0
      where challenge_id = p_challenge and status = 'open' and on_player_id <> v_winner;
    update bets set status = 'won', payout = amount + floor(v_pool * amount / v_wsum)::int
      where challenge_id = p_challenge and status = 'open' and on_player_id = v_winner;
  end if;

  insert into coin_ledger(player_id, amount, reason, challenge_id)
  select bettor_id, payout, 'payout', challenge_id from bets
  where challenge_id = p_challenge and status in ('won', 'void') and payout > 0;
end $$;

create function place_bet(p_challenge_id uuid, p_on_player uuid, p_amount int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_me uuid := require_player(); c challenges;
begin
  perform pg_advisory_xact_lock(4242);
  select * into c from challenges where id = p_challenge_id;
  if not found or c.status not in ('pending', 'confirmed') then raise exception 'Le scommesse sono chiuse'; end if;
  if exists (select 1 from slots where challenge_id = c.id and active and player_id = v_me) then
    raise exception 'Gli sfidanti non puntano';
  end if;
  if not exists (select 1 from slots where challenge_id = c.id and active and player_id = p_on_player) then
    raise exception 'Puoi puntare solo su uno dei due sfidanti';
  end if;
  if exists (select 1 from bets where challenge_id = c.id and bettor_id = v_me and status <> 'refunded') then
    raise exception 'Hai già puntato su questa sfida';
  end if;
  if p_amount is null or p_amount < 1 then raise exception 'Puntata non valida'; end if;
  if p_amount > coins_of(v_me) then raise exception 'Non hai abbastanza bracciate'; end if;
  insert into bets(challenge_id, bettor_id, on_player_id, amount) values (c.id, v_me, p_on_player, p_amount);
  insert into coin_ledger(player_id, amount, reason, challenge_id) values (v_me, -p_amount, 'bet', c.id);
end $$;

create function my_coins() returns int
language sql stable security definer set search_path = public, extensions as $$
  select coins_of(my_player_id());
$$;

-- ===== Agganci a tempi, estrazione settimanale e rimozione =====

create or replace function submit_times(p_challenge_id uuid, p_time1_cs int, p_time2_cs int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_me uuid := require_player(); c challenges;
begin
  perform pg_advisory_xact_lock(4242);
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
  perform settle_bets(c.id);
end $$;

create or replace function tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_week date := week_start_of(p_now);
  w weeks;
  r record;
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
    -- con meno di 2 compagni si aspetta: l'estrazione parte al primo tick in cui sono almeno 2
    if (select count(*) from players where active) >= 2 then
      for r in update challenges set status = 'skipped'
               where status = 'pending' and week_start < v_week returning id
      loop
        perform refund_bets(r.id, null, null);
      end loop;
      perform draw_pair(v_week, p_now);
      update weeks set drawn = true where week_start = v_week;
    end if;
  end if;

  perform expire_invites(p_now);
end $$;

create or replace function admin_remove_player(p_admin text, p_player_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  perform require_admin(p_admin);
  perform pg_advisory_xact_lock(4242);
  update players set active = false where id = p_player_id;
  update devices set player_id = null where player_id = p_player_id;
  perform refund_bets(null, null, p_player_id);
  for r in
    select s.id from slots s join challenges c on c.id = s.challenge_id
    where s.player_id = p_player_id and s.active and c.status in ('pending', 'confirmed')
  loop
    update slots set response = 'removed', responded_at = now() where id = r.id;
    perform substitute(r.id, now());
  end loop;
end $$;

create view bet_board as
select b.challenge_id, b.bettor_id, p.nickname as bettor_nickname, b.on_player_id, b.amount, b.status, b.payout, b.created_at
from bets b join players p on p.id = b.bettor_id
where is_member()
order by b.created_at;

create view standings_coins as
with t as (
  select p.id as player_id, p.nickname, p.photo_path, p.level, coalesce(sum(l.amount), 0)::int as coins
  from players p left join coin_ledger l on l.player_id = p.id
  where p.active and is_member()
  group by p.id
)
select player_id, nickname, photo_path, level, coins, (rank() over (order by coins desc))::int as rank from t;

revoke all on bet_board, standings_coins from public, anon, authenticated;
grant select on bet_board, standings_coins to authenticated;
grant execute on function place_bet(uuid, uuid, int), my_coins() to authenticated;

-- ===== 0006_edit_level.sql =====
-- Sfide Nuoto: ognuno può cambiare il proprio livello da "Modifica il mio profilo".
-- I punti delle sfide già estratte non cambiano: usano il livello salvato al momento dell'estrazione.
drop function update_profile(text, text);
create function update_profile(p_nickname text, p_photo_path text, p_level smallint default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid := require_player();
begin
  begin
    update players set nickname = clean_nickname(p_nickname), photo_path = coalesce(p_photo_path, photo_path),
                       level = case when p_level is null then level else check_level(p_level) end
    where id = v_id;
  exception when unique_violation then
    raise exception 'Nickname già usato';
  end;
end $$;
grant execute on function update_profile(text, text, smallint) to authenticated;

commit;
