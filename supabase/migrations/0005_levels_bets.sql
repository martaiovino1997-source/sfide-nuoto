-- Sfide Nuoto: livelli ferroviari, abbinamento per livello, bonus, bracciate e scommesse.
-- Livelli: 0 = 104, 1 = Regionale, 2 = Intercity, 3 = Freccia Rossa.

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
  begin
    insert into players(nickname, photo_path, level)
    values (clean_nickname(p_nickname), p_photo_path, check_level(p_level)) returning id into v_id;
  exception when unique_violation then
    raise exception 'Nickname già usato';
  end;
  update devices set player_id = v_id where auth_uid = auth.uid();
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
  if v_new is null then
    update challenges set status = 'skipped' where id = s.challenge_id;
    return;
  end if;
  insert into slots(challenge_id, slot, player_id, invited_at) values (s.challenge_id, s.slot, v_new, p_now);
  update players set last_drawn_at = p_now where id = v_new;
  update challenges set status = 'pending', confirmed_at = null where id = s.challenge_id;
  insert into outbox(kind, payload) values ('substitute', jsonb_build_object(
    'challenge_id', s.challenge_id, 'new', nickname_of(v_new), 'other', nickname_of(v_other)));
end $$;
