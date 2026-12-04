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
