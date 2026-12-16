-- Impostazioni iniziali. CAMBIA i due codici prima di eseguire (vedi SETUP.md).
-- Il codice squadra non distingue maiuscole/minuscole; il codice admin sì.
insert into settings(id, team_code_hash, admin_code_hash)
values (1,
  extensions.crypt(upper(btrim('CAMBIAMI-SQUADRA')), extensions.gen_salt('bf')),
  extensions.crypt('CAMBIAMI-ADMIN', extensions.gen_salt('bf')))
on conflict (id) do update set team_code_hash = excluded.team_code_hash, admin_code_hash = excluded.admin_code_hash;
