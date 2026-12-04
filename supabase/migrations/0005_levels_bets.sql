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
