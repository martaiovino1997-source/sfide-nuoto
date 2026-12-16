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
