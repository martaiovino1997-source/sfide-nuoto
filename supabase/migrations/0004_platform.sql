-- Sfide Nuoto: parti che esistono solo su Supabase (non usate nei test locali).
-- Prima di eseguirlo: Database > Extensions > abilita pg_cron e pg_net.
-- Sostituisci TUO-PROGETTO e LA-TUA-SERVICE-ROLE-KEY (vedi SETUP.md).

-- Foto: archivio privato, leggibile e scrivibile solo da chi ha il codice squadra.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;

create policy "foto: lettura squadra" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_member());
create policy "foto: caricamento squadra" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member());

-- Estrazione, scadenze e sostituti: ogni 5 minuti.
select cron.schedule('sfide-tick', '*/5 * * * *', $$ select public.tick() $$);

-- Notifiche: ogni minuto, se c'è qualcosa in coda.
select cron.schedule('sfide-push', '* * * * *', $$
  select net.http_post(
    url := 'https://TUO-PROGETTO.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Authorization', 'Bearer LA-TUA-SERVICE-ROLE-KEY')
  )
  where exists (select 1 from public.outbox where sent_at is null)
$$);
