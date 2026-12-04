-- Sfide Nuoto: parti che esistono solo su Supabase (non usate nei test locali).
-- Prima di eseguirlo: Database > Extensions > abilita pg_cron e pg_net.
-- Sostituisci TUO-PROGETTO e IL-TUO-PUSH-SECRET (vedi SETUP.md). Si può rieseguire senza errori.

-- Foto: archivio privato, leggibile e scrivibile solo da chi ha il codice squadra.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;

drop policy if exists "foto: lettura squadra" on storage.objects;
drop policy if exists "foto: caricamento squadra" on storage.objects;
create policy "foto: lettura squadra" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_member());
create policy "foto: caricamento squadra" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member());

-- Estrazione, scadenze e sostituti: ogni 5 minuti. (Rieseguendo, un job con lo stesso nome viene aggiornato.)
select cron.schedule('sfide-tick', '*/5 * * * *', $$ select public.tick() $$);

-- Notifiche: ogni minuto, se c'è qualcosa in coda.
select cron.schedule('sfide-push', '* * * * *', $$
  select net.http_post(
    url := 'https://TUO-PROGETTO.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Authorization', 'Bearer IL-TUO-PUSH-SECRET')
  )
  where exists (select 1 from public.outbox where sent_at is null)
$$);
