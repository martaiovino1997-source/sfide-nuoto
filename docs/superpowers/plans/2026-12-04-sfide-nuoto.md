# Sfide Nuoto: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una PWA in italiano dove la squadra ha profili con foto e nickname, il server estrae a sorpresa una coppia a settimana per un 50 stile libero, i convocati confermano (o arriva un sostituto), si inseriscono i tempi e si aggiornano due classifiche.

**Architecture:** Tutta la logica di gioco sta in Postgres (Supabase): tabelle, funzioni `security definer` chiamate dal client via RPC, viste per le classifiche e una funzione `tick(now)` che pg_cron lancia ogni 5 minuti per estrazione, scadenze e sostituti. Il client è una PWA React che parla solo con Supabase (accesso anonimo + codice squadra). Le notifiche passano da una tabella `outbox` svuotata da una Edge Function che invia Web Push.

**Tech Stack:** Supabase (Postgres 15+, Auth anonima, Storage, pg_cron, pg_net, Edge Functions Deno), React 18 + TypeScript + Vite, `vite-plugin-pwa`, `@supabase/supabase-js` v2, Vitest + Testing Library, `pg` per i test SQL contro un Postgres 16 locale.

**Spec:** `docs/design.md`

## Global Constraints

- Tutti i testi visibili in italiano.
- Gara unica: "50 stile libero".
- Estrazione: una coppia a settimana (lunedì–domenica, ora `Europe/Rome`), momento casuale tra le 8:00 e le 21:00 locali, segreto ai client.
- Conferma entro 48 ore; rifiuto o scadenza → sostituto; nessuno da estrarre o arriva l'estrazione successiva prima della conferma → sfida "saltata".
- Punti: vittoria 3, pareggio 1 a testa, sconfitta 0. Ordine: punti, vittorie, miglior tempo.
- Tempi salvati in centesimi di secondo (`int`). Formato mostrato `ss,cc` o `m:ss,cc`.
- Foto ritagliate quadrate a 512 px (JPEG) prima del caricamento.
- Nickname unici senza distinzione maiuscole/minuscole, spazi ai lati rimossi, 2–20 caratteri.
- Costo zero: solo piani gratuiti.
- Mobile first: iPhone Safari e Chrome Android.

## Review Focus

1. `tick` lanciato due volte di fila o in parallelo → mai due estrazioni nella stessa settimana (advisory lock + vincoli unici). Test: Task 3 `tick is idempotent`.
2. Cambio ora legale e confini di settimana → la settimana e la fascia 8–21 si calcolano in `Europe/Rome`. Test: Task 3 `draw_at in window across DST`.
3. Compagno rimosso dall'admin mentre è convocato in una sfida non confermata → arriva subito un sostituto. Test: Task 4 `removing an invited player triggers substitute`.
4. Tempo scritto in modi diversi (`31,45`, `31.45`, ` 1:02,30 `, `31`) o non valido (`abc`, `0`, `61,00` senza minuti va bene, `12:00,00` no) → parsing coerente, errore chiaro. Test: Task 6 `parseTime`.
5. "Squalo" e " squalo" → stesso nickname, rifiutato come duplicato. Test: Task 2 `nickname is unique ignoring case and spaces`.

---

## Struttura dei file

```
supabase/
  migrations/
    0001_schema.sql        tabelle, enum, funzioni di supporto, RLS
    0002_game.sql          estrazione, tick, risposte, tempi, sostituti
    0003_views.sql         classifiche e feed
    0004_platform.sql      SOLO su Supabase: storage bucket+policy, pg_cron, pg_net
  functions/send-push/index.ts   svuota outbox, invia Web Push
  seed.sql                 settings iniziali (codici di esempio)
db-tests/
  harness.ts               avvia Postgres locale temporaneo, stub di auth, applica 0001–0003
  *.test.ts                test SQL
src/
  lib/supabase.ts  lib/api.ts  lib/session.ts  lib/time.ts  lib/photo.ts  lib/push.ts  lib/platform.ts
  components/Avatar.tsx  Reveal.tsx  ChallengeCard.tsx  TimeForm.tsx  TabBar.tsx
  screens/Join.tsx  ProfileSetup.tsx  Home.tsx  Standings.tsx  Archive.tsx  Team.tsx  Admin.tsx  InstallHelp.tsx
  App.tsx  main.tsx  styles.css
SETUP.md                   guida passo passo (italiano) per Supabase + Netlify
```

---

### Task 1: Progetto, harness dei test SQL

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx` (placeholder), `db-tests/harness.ts`, `db-tests/harness.test.ts`, `.gitignore`

**Interfaces:**
- Produces: `startDb(): Promise<Db>` con `Db = { query(sql, params?), as(authUid: string | null): Db, close() }`. `as(uid)` esegue ogni query in una transazione con `set local role authenticated` e `set local request.jwt.claim.sub = uid` (null → role `anon`). Script npm: `test` (vitest tutto), `test:db`, `dev`, `build`.

- [ ] **Step 1:** Scaffolding Vite React-TS a mano, dipendenze: `react react-dom @supabase/supabase-js`, dev: `vite @vitejs/plugin-react typescript vitest jsdom @testing-library/react @testing-library/user-event pg @types/pg vite-plugin-pwa`.
- [ ] **Step 2: Test del harness** `db-tests/harness.test.ts`:
```ts
test('auth.uid reflects as()', async () => {
  const db = await startDb();
  const r = await db.as('00000000-0000-0000-0000-000000000001').query('select auth.uid() as u');
  expect(r.rows[0].u).toBe('00000000-0000-0000-0000-000000000001');
  await db.close();
});
```
- [ ] **Step 3:** Esegui `npx vitest run db-tests` → FAIL.
- [ ] **Step 4:** `harness.ts`: `initdb` in una cartella temporanea (`/usr/lib/postgresql/16/bin`), `pg_ctl start` su porta libera, crea ruoli `anon`, `authenticated`, `service_role`, schema `auth` con `auth.uid()` che legge `current_setting('request.jwt.claim.sub', true)::uuid`, poi applica in ordine `0001`–`0003` se esistono. Ogni `startDb()` crea un database nuovo (`template0`) così i test sono isolati; `close()` lo elimina. Il cluster si ferma in `globalTeardown`.
- [ ] **Step 5:** Test → PASS. `npm run build` → ok.
- [ ] **Step 6:** Commit `chore: scaffolding e harness test SQL`.

### Task 2: Schema, accesso con codice squadra, profili

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `supabase/seed.sql`, `db-tests/access.test.ts`

**Interfaces:**
- Produces (tabelle): `settings(id int pk check id=1, team_code_hash text, admin_code_hash text)`; `players(id uuid pk, nickname text, photo_path text, active bool default true, last_drawn_at timestamptz, created_at)` con indice unico su `lower(btrim(nickname))` where active; `devices(auth_uid uuid pk, player_id uuid null references players, joined_at)`.
- Produces (funzioni, tutte `security definer`, `grant execute to authenticated`):
  - `is_member() returns bool` — vero se `auth.uid()` è in `devices`.
  - `join_team(p_code text) returns bool` — confronta con `crypt()` (pgcrypto); se giusto inserisce `devices` e ritorna true.
  - `create_player(p_nickname text, p_photo_path text) returns uuid` — richiede `is_member()`, valida nickname (2–20 dopo trim), collega il device.
  - `claim_player(p_player_id uuid) returns void` — collega il device a un giocatore attivo.
  - `update_profile(p_nickname text, p_photo_path text) returns void` — sul giocatore del device.
  - `my_player_id() returns uuid`.
  - `admin_check(p_code text) returns bool`, `admin_set_team_code(p_admin text, p_new text)`.
- RLS: `players` select solo se `is_member()`; nessuna scrittura diretta (solo RPC). `settings`, `devices` senza accesso diretto.

- [ ] **Step 1: Test** in `access.test.ts`:
  - `wrong code is rejected`: `join_team('SBAGLIATO')` → false; `select * from players` come quell'utente → 0 righe anche con giocatori presenti.
  - `right code grants access`: dopo `join_team('DELFINI')` → true e `players` leggibile.
  - `create and claim`: `create_player('Squalo','p/1.jpg')` ritorna id; un secondo device fa `claim_player(id)` e `my_player_id()` = id.
  - `nickname is unique ignoring case and spaces`: dopo `Squalo`, `create_player(' squalo ', …)` lancia errore con messaggio `Nickname già usato`.
  - `nickname length`: `'A'` e 21 caratteri → errore `Il nickname deve avere da 2 a 20 caratteri`.
  - `non-member cannot create`: senza `join_team` → errore `Codice squadra richiesto`.
  - `admin changes team code`: `admin_set_team_code('ADMIN','NUOVO')`; `join_team('DELFINI')` → false, `join_team('NUOVO')` → true. Codice admin sbagliato → errore `Codice admin non valido`.
  - (Il seed di test inserisce `settings` con `crypt('DELFINI', gen_salt('bf'))` e `crypt('ADMIN', …)`.)
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Scrivi `0001_schema.sql` (`create extension if not exists pgcrypto`) e `seed.sql` (codici segnaposto, da cambiare in SETUP).
- [ ] **Step 4:** Esegui → PASS.
- [ ] **Step 5:** Commit `feat(db): schema, codice squadra e profili`.

### Task 3: Momento dell'estrazione, estrazione con rotazione, `tick`

**Files:**
- Create: `supabase/migrations/0002_game.sql`, `db-tests/draw.test.ts`

**Interfaces:**
- Consumes: tabelle Task 2.
- Produces (tabelle): `weeks(week_start date pk, draw_at timestamptz null, drawn bool default false)` (nessun accesso client); `challenges(id uuid pk, week_start date, status text check in ('pending','confirmed','completed','skipped'), created_at, confirmed_at, completed_at, entered_by uuid)` unico su `week_start`; `slots(id uuid pk, challenge_id, slot smallint check in (1,2), player_id, invited_at, response text check in ('pending','accepted','declined','expired'), responded_at, active bool, time_cs int)` con indice unico su `(challenge_id, slot) where active`; `outbox(id bigserial, kind text, player_id uuid null, payload jsonb, created_at, sent_at)`.
- Produces (funzioni, non esposte ai client salvo dove detto):
  - `week_start_of(p_ts timestamptz) returns date` — lunedì della settimana in `Europe/Rome`.
  - `pick_draw_at(p_week date, p_now timestamptz) returns timestamptz` — minuto casuale uniforme tra tutti i minuti `[08:00, 21:00)` locali dei 7 giorni della settimana che sono `>= p_now`; null se non ne resta nessuno.
  - `pick_player(p_exclude uuid[], p_now timestamptz) returns uuid` — tra i giocatori attivi non esclusi, peso `w = 10` se `last_drawn_at` è null, altrimenti `1 + least(floor(giorni_da_last_drawn/7), 8)`; sceglie con chiave `-ln(random())/w` minima. Null se nessuno.
  - `draw_pair(p_week date, p_now timestamptz) returns uuid` — sceglie 2 giocatori (il secondo escludendo il primo); se la coppia coincide con quella della sfida precedente (ultima per `created_at`) e ci sono almeno 3 attivi, rifà il secondo escludendo anche il compagno precedente. Crea `challenges(pending)` + 2 `slots(pending, active)`, aggiorna `last_drawn_at` dei due, scrive `outbox(kind='draw')`. Ritorna id sfida.
  - `tick(p_now timestamptz default now()) returns void` — prende `pg_advisory_xact_lock(4242)`; settimana corrente: se manca la riga `weeks` la crea con `pick_draw_at` (se null → `drawn=true`, nessuna sfida); se `draw_at <= p_now` e non `drawn`: segna `skipped` le sfide `pending` di settimane precedenti, poi `draw_pair` se ci sono ≥ 2 attivi, e `drawn=true`. Poi chiama `expire_invites(p_now)` (Task 4).

- [ ] **Step 1: Test** in `draw.test.ts` (giocatori creati via SQL diretto come superuser):
  - `draw_at in window`: per 200 chiamate `pick_draw_at('2026-12-07', '2026-12-06 23:00Z')` ogni risultato, convertito in `Europe/Rome`, ha data tra 7 e 13 dicembre e ora in `[8:00, 21:00)`; ci sono almeno 5 giorni diversi.
  - `draw_at in window across DST`: stessa verifica per la settimana del `2027-03-22` e del `2027-10-25`.
  - `draw_at respects now`: con `p_now` = domenica 20:59 locale → risultato `>= p_now`; con domenica 21:00 → null.
  - `no draw before draw_at`: imposta `weeks.draw_at` a domani, `tick(now)` → 0 sfide.
  - `draw happens after draw_at`: con 5 giocatori e `draw_at` passato, `tick` → 1 sfida `pending`, 2 slot attivi con giocatori diversi, 1 riga `outbox` `draw`, `weeks.drawn = true`.
  - `tick is idempotent`: due `tick` di fila e due `tick` in parallelo su due connessioni → sempre 1 sfida.
  - `fewer than 2 players`: con 1 giocatore → nessuna sfida, `drawn=true`.
  - `rotation favours never drawn`: 10 giocatori, 8 estratti ieri, 2 mai estratti; su 300 `draw_pair` in transazioni annullate la coppia dei 2 mai estratti esce in più del 40% dei casi.
  - `no repeat of last pair`: con 3 giocatori e sfida precedente A–B, 50 `draw_pair` → mai {A,B}.
  - `previous unconfirmed challenge becomes skipped`: sfida della settimana prima `pending`, nuova estrazione → la vecchia è `skipped`.
- [ ] **Step 2:** Esegui → FAIL.
- [ ] **Step 3:** Implementa in `0002_game.sql`.
- [ ] **Step 4:** Esegui → PASS.
- [ ] **Step 5:** Commit `feat(db): estrazione settimanale casuale con rotazione`.

### Task 4: Conferme, sostituti, rimozione, tempi

**Files:**
- Modify: `supabase/migrations/0002_game.sql`
- Create: `db-tests/confirm.test.ts`

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `substitute(p_slot_id uuid, p_now timestamptz) returns void` (interna) — disattiva lo slot; esclude tutti i giocatori che hanno avuto uno slot in quella sfida; `pick_player`; se trovato crea nuovo slot `pending` stesso numero, aggiorna `last_drawn_at`, `outbox(kind='substitute')`; altrimenti sfida `skipped`.
  - `expire_invites(p_now timestamptz) returns void` (interna) — slot attivi `pending` con `invited_at + interval '48 hours' <= p_now` → `expired` e `substitute`.
  - `respond(p_challenge_id uuid, p_accept bool) returns void` (client) — solo il giocatore dello slot attivo; solo se sfida `pending`. Accetta → `accepted`; se entrambi accettati → sfida `confirmed`, `outbox(kind='confirmed')`. Rifiuta → `declined` e `substitute(now())`.
  - `submit_times(p_challenge_id uuid, p_time1_cs int, p_time2_cs int) returns void` (client, ogni membro con profilo) — solo se `confirmed` o `completed`; tempi `1..59999`; salva su slot 1 e 2 attivi, `status='completed'`, `entered_by = my_player_id()`, `completed_at`.
  - `admin_remove_player(p_admin text, p_player_id uuid) returns void` — `active=false`; i suoi slot attivi in sfide `pending`/`confirmed` → `substitute`; scollega i suoi device.
  - `admin_draw_now(p_admin text) returns void` — imposta `draw_at = now()` per la settimana corrente se non ancora `drawn`, poi `tick()`. Errore `Estrazione già fatta questa settimana` altrimenti.

- [ ] **Step 1: Test** in `confirm.test.ts`:
  - `both accept confirms`: entrambi `respond(true)` → `confirmed`.
  - `only invited can respond`: un terzo → errore `Non sei tra i convocati`.
  - `decline brings substitute`: B rifiuta → nuovo slot attivo per lo slot di B con giocatore ≠ A, ≠ B; A resta `accepted` se aveva accettato; outbox `substitute`.
  - `expiry after 48h`: `tick(invited_at + 47h59m)` → nulla; `tick(invited_at + 48h)` → sostituto.
  - `no one left skips`: 3 giocatori, A–B, B rifiuta, arriva C, C rifiuta → `skipped`.
  - `removing an invited player triggers substitute`.
  - `times only when confirmed`: su `pending` → errore `La sfida non è ancora confermata`.
  - `submit and correct times`: `submit_times(id, 3145, 3210)` → `completed`, `entered_by` corretto; nuova chiamata `(3100, 3210)` sovrascrive.
  - `invalid time`: `0` o `60000` → errore `Tempo non valido`.
  - `admin_draw_now` crea la sfida subito; seconda chiamata → errore.
- [ ] **Step 2:** FAIL. **Step 3:** implementa. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(db): conferme, sostituti e tempi`.

### Task 5: Classifiche e feed

**Files:**
- Create: `supabase/migrations/0003_views.sql`, `db-tests/views.test.ts`

**Interfaces:**
- Produces (viste con `security_invoker = false` filtrate da `is_member()`, grant select a `authenticated`):
  - `standings_points(player_id, nickname, photo_path, played int, wins int, draws int, losses int, points int, best_cs int, rank int)` — solo sfide `completed`, tutti i giocatori attivi (anche a 0), ordinati punti desc, vittorie desc, `best_cs` asc nulls last.
  - `standings_fastest(player_id, nickname, photo_path, best_cs int null, rank int null)` — `best_cs` asc nulls last; rank null se nessun tempo.
  - `challenge_feed(id, week_start, status, created_at, completed_at, entered_by_nickname, p1_id, p1_nickname, p1_photo, p1_response, p1_time_cs, p2_…)` — slot attivi, ordinato per `created_at` desc. Il client lo usa sia per la sfida corrente (prima riga) sia per l'archivio.
- [ ] **Step 1: Test:** vittoria 3/0, pareggio 1/1, ordine con parità di punti decisa da vittorie poi tempo, giocatore senza sfide presente con 0 punti, `standings_fastest` con "nessun tempo" in fondo, non membro vede 0 righe, feed mostra il sostituto e non lo slot disattivato.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(db): classifiche e archivio`.

### Task 6: Libreria client (tempi, foto, sessione, API)

**Files:**
- Create: `src/lib/time.ts`, `src/lib/time.test.ts`, `src/lib/photo.ts`, `src/lib/platform.ts`, `src/lib/platform.test.ts`, `src/lib/supabase.ts`, `src/lib/session.ts`, `src/lib/api.ts`, `.env.example`

**Interfaces:**
- Produces:
  - `parseTime(s: string): number | null` (centesimi), `formatTime(cs: number): string`.
  - `cropToSquareJpeg(file: File, size = 512): Promise<Blob>` (canvas, `createImageBitmap`, qualità 0.85).
  - `installPlatform(ua: string, standalone: boolean): 'ios' | 'android' | 'installed' | 'other'`.
  - `supabase` client da `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
  - `ensureSession(): Promise<void>` (signInAnonymously se manca la sessione).
  - `api` con: `joinTeam(code)`, `isMember()`, `myPlayerId()`, `listPlayers()`, `createPlayer(nick, photo: Blob)` (carica in `photos/<uuid>.jpg` poi RPC), `claimPlayer(id)`, `updateProfile(nick, photo?: Blob)`, `feed(limit?)`, `respond(id, accept)`, `submitTimes(id, t1, t2)`, `standingsPoints()`, `standingsFastest()`, `photoUrl(path)` (signed URL, cache in memoria 50 min), `adminCheck(code)`, `adminRemovePlayer`, `adminSetTeamCode`, `adminDrawNow`. Tipi `Player`, `FeedRow`, `PointsRow`, `FastestRow` come le viste del Task 5. Gli errori RPC diventano `Error` con il messaggio italiano del database.
- [ ] **Step 1: Test** `time.test.ts`: `parseTime('31,45')=3145`, `'31.45'=3145`, `' 1:02,30 '=6230`, `'31'=3100`, `'31,4'=3140`, `'61,00'=6100`; null per `'abc'`, `''`, `'0'`, `'1:75,00'`, `'12:00,00'`; `formatTime(3145)='31,45'`, `formatTime(6230)='1:02,30'`, `formatTime(905)='9,05'`. `platform.test.ts`: UA iPhone Safari → `ios`, Android Chrome → `android`, `standalone=true` → `installed`.
- [ ] **Step 2–4:** FAIL → implementa → PASS (le parti con rete non hanno test unitari).
- [ ] **Step 5:** Commit `feat(client): libreria tempi, foto, sessione e api`.

### Task 7: Ingresso, profilo, installazione

**Files:**
- Create: `src/screens/Join.tsx`, `src/screens/ProfileSetup.tsx`, `src/screens/InstallHelp.tsx`, `src/components/Avatar.tsx`, `src/App.tsx` (routing a stati), `src/styles.css`, `src/screens/onboarding.test.tsx`

**Interfaces:**
- Consumes: `api`, `installPlatform`.
- Produces: `App` decide la schermata: non membro → `Join`; membro senza profilo → `ProfileSetup` (crea nuovo o "Sono già in squadra" con lista per `claimPlayer`); altrimenti l'app con `TabBar`. `InstallHelp` si mostra al primo avvio se `installPlatform` non è `installed`, chiudibile, ricordato in `localStorage('installHelpSeen')`.
- [ ] **Step 1: Test** (con `vi.mock('../lib/api')`): codice sbagliato → testo "Codice non valido"; codice giusto → appare "Crea il tuo profilo"; senza foto il pulsante "Entra in squadra" è disabilitato; errore duplicato mostra "Nickname già usato"; testi iOS contengono "Condividi" e "Aggiungi a Home", Android "Installa app".
- [ ] **Step 2–4:** FAIL → implementa → PASS. Stile: tema acqua (blu profondo `#0b3d91`, azzurro `#29b6f6`, bianco), pulsanti grandi, font di sistema.
- [ ] **Step 5:** Commit `feat(ui): ingresso, profilo e guida installazione`.

### Task 8: Home, rivelazione, conferma, tempi

**Files:**
- Create: `src/screens/Home.tsx`, `src/components/Reveal.tsx`, `src/components/ChallengeCard.tsx`, `src/components/TimeForm.tsx`, `src/components/TabBar.tsx`, `src/screens/home.test.tsx`

**Interfaces:**
- Consumes: `api.feed`, `api.respond`, `api.submitTimes`, `parseTime`, `formatTime`.
- Produces: Home mostra la prima riga del feed se non è `completed`/`skipped` da più di 7 giorni, altrimenti "Nessuna sfida in corso: la prossima estrazione arriverà a sorpresa!". La rivelazione si mostra quando l'id dello slot più recente non è in `localStorage('seenSlots')` (vale anche per i sostituti); animazione ~2,5 s (foto che entrano dai lati, "VS", "50 stile libero"), pulsante "Vai alla sfida". Stato per i convocati in `pending`: pulsanti "Accetto"/"Rifiuto" (rifiuto con conferma "Sicuro? Verrà estratto un sostituto"); per gli altri "In attesa di conferma" con spunta per chi ha già accettato. `confirmed`: pulsante "Inserisci tempi" → `TimeForm` (due campi con nickname, errore "Tempo non valido"). `completed`: tempi, vincitore con 🏆 o "Pareggio!", "inserito da X", pulsante "Correggi tempi". Aggiornamento automatico ogni 60 s e al ritorno in primo piano (`visibilitychange`).
- [ ] **Step 1: Test:** rivelazione al primo render e non al secondo; convocato vede "Accetto"; non convocato vede "In attesa di conferma"; rifiuto chiama `respond(id,false)` dopo la conferma; `TimeForm` con `31,45`/`32,10` chiama `submitTimes(id,3145,3210)`; `abc` mostra "Tempo non valido" e non chiama l'api; `completed` con tempi uguali mostra "Pareggio!".
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(ui): home con rivelazione, conferma e tempi`.

### Task 9: Classifiche, archivio, squadra, admin

**Files:**
- Create: `src/screens/Standings.tsx`, `src/screens/Archive.tsx`, `src/screens/Team.tsx`, `src/screens/Admin.tsx`, `src/screens/lists.test.tsx`

**Interfaces:**
- Consumes: `api`.
- Produces: `Standings` con schede "Re delle sfide" (posizione, foto, nickname, punti, V-P-S) e "Più veloci" (posizione, foto, nickname, tempo o "—"); medaglie 🥇🥈🥉 ai primi tre. `Archive`: righe del feed con settimana ("Settimana del 7 dic"), coppia, tempi o stato ("Saltata", "Da disputare", "In attesa di conferma"). `Team`: griglia profili; il proprio con "Modifica" (nickname + nuova foto). Piè di pagina di `Team`: link "Area admin" → `Admin` (campo codice admin, poi: rimuovi compagno con conferma, cambia codice squadra, "Estrai adesso").
- [ ] **Step 1: Test:** ordine e medaglie con dati finti; "—" per chi non ha tempo; archivio mostra "Saltata"; admin con codice errato mostra "Codice admin non valido" e non mostra le azioni.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(ui): classifiche, archivio, squadra e admin`.

### Task 10: PWA, notifiche push, piattaforma Supabase, guida

**Files:**
- Modify: `vite.config.ts` (vite-plugin-pwa: nome "Sfide Nuoto", `short_name` "Sfide", `display: standalone`, colori tema, icone 192/512 + maskable in `public/icons/`), `src/screens/Team.tsx` (pulsante notifiche)
- Create: `src/lib/push.ts`, `src/sw-push.ts` (gestori `push` e `notificationclick` importati nel service worker), `supabase/migrations/0004_platform.sql`, `supabase/functions/send-push/index.ts`, `SETUP.md`, `netlify.toml`

**Interfaces:**
- Produces: tabella `push_subscriptions(endpoint text pk, player_id, p256dh, auth, created_at)` e RPC `save_push_subscription(p_endpoint, p_p256dh, p_auth)` (in `0002_game.sql`, testata in Task 4 style: un membro salva, un non membro → errore). `enablePush(): Promise<'ok'|'denied'|'unsupported'|'needs-install'>` in `push.ts` (`needs-install` su iOS non in standalone). Edge Function `send-push`: legge `outbox` con `sent_at is null`, testi: `draw` → "🏊 Estrazione! {A} vs {B}, 50 stile libero", `substitute` → "🔄 {X} entra in sfida al posto di un compagno", `confirmed` → "✅ Sfida confermata: {A} vs {B}"; invia a tutte le iscrizioni con `jsr:@negrel/webpush` e chiavi VAPID dai secret; elimina le iscrizioni con risposta 404/410; segna `sent_at`. `0004_platform.sql`: bucket privato `photos` con policy select/insert/update per `public.is_member()`, `cron.schedule('tick','*/5 * * * *', 'select public.tick()')`, `cron.schedule('push','* * * * *', …net.http_post verso send-push…)`.
- [ ] **Step 1: Test** `push.test.ts`: `enablePush` ritorna `needs-install` con UA iPhone non standalone e `unsupported` senza `PushManager`. Test SQL per `save_push_subscription`.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5: Verifica build:** `npm run build` genera `dist/manifest.webmanifest` e `dist/sw.js`; `npx vite preview` + Playwright (viewport iPhone 13) con api finta (`VITE_FAKE_API=1` che sostituisce `api` con dati in memoria) → screenshot di Join, Home con rivelazione, Classifiche, senza errori in console.
- [ ] **Step 6:** `SETUP.md` in italiano, passo passo: account Supabase, nuovo progetto (regione EU), abilitare accesso anonimo, applicare le migrazioni dall'editor SQL nell'ordine, impostare i propri codici squadra/admin con l'SQL fornito, abilitare pg_cron e pg_net, creare chiavi VAPID (`npx web-push generate-vapid-keys`) e salvarle nei secret, deploy della funzione, account Netlify, collegare il repository o trascinare `dist`, variabili `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`/`VITE_VAPID_PUBLIC_KEY`, messaggio da mandare nel gruppo WhatsApp.
- [ ] **Step 7:** Commit `feat: PWA, notifiche e guida di installazione`.
