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
