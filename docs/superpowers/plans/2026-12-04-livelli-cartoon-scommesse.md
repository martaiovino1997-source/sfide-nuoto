# Livelli, foto cartoon, scommesse: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aggiungere a Sfide Nuoto i livelli ferroviari (abbinamento + bonus), l'effetto fumetto sulle foto calcolato sul telefono e le scommesse con bracciate finte.

**Architecture:** Nuova migrazione `0005_levels_bets.sql` sopra le esistenti (stesso stile: tabelle senza accesso diretto, RPC `security definer`, viste filtrate da `is_member()`). Le bracciate sono un registro di movimenti (`coin_ledger`): il saldo è la somma, la liquidazione di una sfida si può rifare quando i tempi vengono corretti. L'effetto fumetto è una funzione pura su `ImageData` nel client.

**Tech Stack:** come prima (Supabase/Postgres, React + Vite PWA, Vitest, Postgres 16 locale per i test SQL).

**Spec:** `docs/design-2-livelli-cartoon-scommesse.md` (estende `docs/design.md`)

## Global Constraints

- Livelli: `0`=104 🚃, `1`=Regionale 🚆, `2`=Intercity 🚄, `3`=Freccia Rossa 🚅. Nomi esatti: "104", "Regionale", "Intercity", "Freccia Rossa".
- Fattore livello nell'estrazione del secondo sfidante e dei sostituti: distanza 0 ×4, 1 ×2, 2 ×0,5, 3 ×0,25. Nessuno escluso per livello.
- Punti: vittoria 3 + max(0, livello avversario − livello vincitore); pareggio 1; sconfitta 0. Livello fotografato al momento della convocazione (`slots.level`).
- Bracciate: 100 alla creazione del profilo; +10 a tutti gli attivi a ogni estrazione settimanale (non per i sostituti). Mai soldi veri.
- Scommesse aperte con sfida `pending` o `confirmed`; una puntata (non rimborsata) per persona e sfida; importo 1..saldo; gli sfidanti attivi non puntano.
- Vincite: chi indovina riprende la puntata + floor(monte perdenti × puntata / totale puntate vincenti). Pareggio: tutti riprendono la puntata. Rimborsi definitivi: sfida saltata, sfidante su cui si è puntato sostituito, chi ha puntato diventa sostituto, chi ha puntato viene tolto dalla squadra.
- Testi in italiano. La foto originale non viene mai caricata.

## Review Focus

1. Tempi corretti dopo la liquidazione → le vincite si ricalcolano, nessuna bracciata creata o persa due volte. Test: Task 3 `settlement is recomputed when times change`.
2. Puntata più alta del saldo, puntata 0 o negativa, doppia puntata → rifiutate. Test: Task 3 `bet validation`.
3. Chi ha puntato viene estratto come sostituto → rimborsato e da lì non può puntare. Test: Task 3 `bettor drawn as substitute is refunded`.
4. Cambio di livello dopo una sfida → la classifica passata non cambia. Test: Task 2 `level change does not rewrite past points`.
5. Foto molto scura/chiara o piccola → l'effetto produce comunque un'immagine valida 512×512. Test: Task 4 `cartoonize keeps size on flat images`.

---

## File

```
supabase/migrations/0005_levels_bets.sql   livelli, fattore livello, bonus, bracciate, scommesse
db-tests/levels.test.ts  db-tests/bets.test.ts
src/lib/levels.ts        nomi/icone dei livelli
src/lib/cartoon.ts (+ .test.ts)   cartoonize(ImageData) e photoToCartoon(File)
src/components/LevelBadge.tsx  src/components/BetPanel.tsx
modifiche: harness, fixtures, types, realApi, fakeApi, ProfileSetup, ChallengeCard, Reveal, Home, Standings, Team, Admin, SETUP.md
```

### Task 1: Livelli nel database

**Files:** Create `supabase/migrations/0005_levels_bets.sql`, `db-tests/levels.test.ts`. Modify `db-tests/global-setup.ts` (applica tutte le migrazioni tranne `0004_platform.sql`), `db-tests/fixtures.ts` (`player(db, nick, level = 1)`).

**Interfaces:**
- Produces: `players.level smallint not null default 1 check (level between 0 and 3)`; `slots.level smallint` riempito da trigger `before insert` con il livello attuale del giocatore; `create_player(p_nickname text, p_photo_path text, p_level smallint) returns uuid` (la versione a 2 argomenti viene eliminata); `admin_set_level(p_admin text, p_player_id uuid, p_level smallint)`; policy `players_read` invariata (vede `level`).
- [ ] **Step 1: Test:** `create_player` salva il livello; livello 4 o null → errore `Livello non valido`; un membro non può cambiare il proprio livello (nessuna RPC lo permette: `update_profile` non lo tocca); `admin_set_level` lo cambia, con codice sbagliato → `Codice admin non valido`; `draw_pair` salva in `slots.level` il livello dei giocatori.
- [ ] **Step 2–4:** FAIL → implementa → PASS (anche i test vecchi, con la fixture aggiornata).
- [ ] **Step 5:** Commit `feat(db): livelli ferroviari`.

### Task 2: Abbinamento per livello e bonus in classifica

**Files:** Modify `0005_levels_bets.sql` (ridefinisce `pick_player`, `draw_pair`, `substitute`, `race_results`, `standings_points`, `challenge_feed`), Create test in `db-tests/levels.test.ts`.

**Interfaces:**
- Produces: `pick_player(p_exclude uuid[], p_now timestamptz, p_ref uuid default null)` — con `p_ref` il peso di rotazione è moltiplicato per il fattore livello rispetto a `p_ref`. `draw_pair` usa `p_ref = a` per il secondo; `substitute` usa come riferimento l'altro sfidante attivo. `race_results` aggiunge `points` per riga; `standings_points` somma i punti (ordine invariato: punti, vittorie, miglior tempo) e aggiunge `level`; `standings_fastest` aggiunge `level`; `challenge_feed` aggiunge `p1_level`, `p2_level` (da `slots.level`).
- [ ] **Step 1: Test:** `level factor favours similar levels` — 1 giocatore Freccia Rossa A, 4 Freccia Rossa e 4 104 con la stessa rotazione; su 300 `pick_player('{A}', now, A)` gli stessi livelli escono più di 4 volte tanto dei 104 per persona (atteso 16×); `no one is excluded by level` — con A Freccia Rossa e un solo altro giocatore 104 la coppia esce; `bonus for beating a higher level` — 104 batte Freccia Rossa → 6 punti, Freccia Rossa batte 104 → 3; `level change does not rewrite past points`; `feed shows levels`.
- [ ] **Step 2–4:** FAIL → implementa → PASS (anche `views.test.ts` e `draw.test.ts`).
- [ ] **Step 5:** Commit `feat(db): abbinamento per livello e bonus`.

### Task 3: Bracciate e scommesse

**Files:** Modify `0005_levels_bets.sql`; Create `db-tests/bets.test.ts`.

**Interfaces:**
- Produces (tabelle, nessun accesso diretto): `coin_ledger(id bigserial, player_id uuid, amount int, reason text check in ('start','weekly','bet','payout','refund'), challenge_id uuid null, created_at)`; `bets(id uuid, challenge_id, bettor_id, on_player_id, amount int check > 0, status text check in ('open','won','lost','void','refunded') default 'open', payout int null, created_at)` con unico `(challenge_id, bettor_id) where status <> 'refunded'`.
- Funzioni interne: `coins_of(p uuid) returns int`; `refund_bets(p_challenge uuid, p_on_player uuid default null, p_bettor uuid default null)` — rimborsa (status `refunded`, ledger `refund`) le puntate `open` filtrate; `settle_bets(p_challenge uuid)` — cancella i `payout` precedenti di quella sfida, rimette `open` le puntate `won/lost/void`, poi liquida secondo i Global Constraints.
- Agganci: `create_player` → ledger `start` +100; `draw_pair` → ledger `weekly` +10 a ogni attivo (prima di convocare); `substitute` → `refund_bets(ch, on_player = sostituito)` e `refund_bets(ch, bettor = nuovo sfidante)`, se la sfida salta `refund_bets(ch)`; `tick` quando segna `skipped` le vecchie → `refund_bets`; `submit_times` → `settle_bets`; `admin_remove_player` → `refund_bets` di tutte le sue puntate aperte.
- RPC: `place_bet(p_challenge_id uuid, p_on_player uuid, p_amount int)` con errori `Le scommesse sono chiuse`, `Gli sfidanti non puntano`, `Puoi puntare solo su uno dei due sfidanti`, `Hai già puntato su questa sfida`, `Puntata non valida`, `Non hai abbastanza bracciate`; `my_coins() returns int`.
- Viste: `bet_board(challenge_id, bettor_id, bettor_nickname, on_player_id, amount, status, payout, created_at)`; `standings_coins(player_id, nickname, photo_path, level, coins, rank)` (attivi, coins desc).
- [ ] **Step 1: Test** (`bets.test.ts`): `new player has 100`; `weekly draw gives 10 to everyone`; `bet validation` (0, negativo, oltre il saldo, doppia, su un non sfidante, sfida completata/saltata); `challengers cannot bet`; `winners split the losers pool` (A punta 30 su X, B 10 su X, C 20 su Y; vince X → A +30+15, B +10+5, C 0); `draw refunds everyone`; `nobody on the winner loses all`; `settlement is recomputed when times change` (saldi totali coerenti dopo correzione che inverte il vincitore); `substituted challenger refunds bets on them`; `bettor drawn as substitute is refunded`; `skipped challenge refunds`; `removed bettor is refunded and leaves coin standings`; `bet_board and standings_coins hidden from non members`.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(db): bracciate e scommesse`.

### Task 4: Effetto fumetto

**Files:** Create `src/lib/cartoon.ts`, `src/lib/cartoon.test.ts`; Modify `src/lib/photo.ts`.

**Interfaces:**
- Produces: `type Pixels = { data: Uint8ClampedArray; width: number; height: number }`; `cartoonize(img: Pixels): Pixels` (nuovo buffer stesso formato); `photoToCartoon(file: Blob, size = 512): Promise<Blob>` in `photo.ts` = ritaglio quadrato → `cartoonize` → JPEG 0.9. `cropToSquareJpeg` resta per uso interno.
- Algoritmo: sfocatura box raggio 2 (2 passate), quantizzazione di ogni canale a 5 livelli (`round(v/255*4)*255/4`), bordi con Sobel sulla luminanza della versione sfocata, soglia 90 → pixel `#1b1b2f`.
- [ ] **Step 1: Test:** `cartoonize keeps size on flat images` (32×32 tutto nero e tutto bianco: dimensioni uguali, nessun pixel di bordo); `few colours` (gradiente 64×64 → ≤ 125 colori distinti, molti meno dell'originale); `edges become dark` (metà rossa/metà blu 32×32: i pixel sulla colonna centrale sono `#1b1b2f`, quelli a 8 px dal bordo no).
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(client): effetto fumetto sulle foto`.

### Task 5: Livelli, privacy e cartoon nell'interfaccia

**Files:** Create `src/lib/levels.ts`, `src/components/LevelBadge.tsx`; Modify `src/lib/types.ts`, `realApi.ts`, `fakeApi.ts`, `ProfileSetup.tsx`, `ChallengeCard.tsx`, `Reveal.tsx`, `Standings.tsx`, `Team.tsx`, `Admin.tsx`, test esistenti.

**Interfaces:**
- Produces: `LEVELS = [{ id: 0, name: '104', icon: '🚃' }, { id: 1, name: 'Regionale', icon: '🚆' }, { id: 2, name: 'Intercity', icon: '🚄' }, { id: 3, name: 'Freccia Rossa', icon: '🚅' }]`; `<LevelBadge level={n} />` → testo `"🚅 Freccia Rossa"`. `Player.level`, `FeedRow.p1_level/p2_level`, `PointsRow.level`, `FastestRow.level`. Api: `createPlayer(nickname, photo, level)`, `adminSetLevel(code, playerId, level)`.
- ProfileSetup: gruppo radio "Il tuo livello" (obbligatorio per creare), testo `Usa un soprannome, non il tuo nome e cognome. La foto diventa un cartone e la vede solo la squadra.`, l'anteprima usa `photoToCartoon`. Modifica profilo: niente scelta livello (nota "Il livello lo cambia l'admin").
- Admin: per ogni compagno un `<select aria-label="Livello di {nick}">` → `adminSetLevel`.
- [ ] **Step 1: Test:** creazione senza livello → pulsante disabilitato; scelto "Intercity" → `createPlayer('Squalo', blob, 2)`; avviso privacy visibile; card e rivelazione mostrano `🚅 Freccia Rossa`; admin cambia livello → `adminSetLevel('ADMIN','b',3)`.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(ui): livelli, avviso privacy e foto cartoon`.

### Task 6: Pannello scommesse e "Re delle scommesse"

**Files:** Create `src/components/BetPanel.tsx`; Modify `types.ts`, `realApi.ts`, `fakeApi.ts`, `Home.tsx`, `Standings.tsx`; test in `src/screens/bets.test.tsx`.

**Interfaces:**
- Produces: tipi `BetRow`, `CoinsRow`; api `bets(challengeId): Promise<BetRow[]>`, `placeBet(challengeId, onPlayerId, amount)`, `myCoins(): Promise<number>`, `standingsCoins(): Promise<CoinsRow[]>`.
- BetPanel (sotto la card in Home, per sfide non saltate): titolo "Scommesse 🪙"; totale per sfidante (`🪙 40 su Squalo`); elenco puntate (`Orca 🪙 20 su Squalo`, con `+15`/`perso` dopo la liquidazione); se sono uno sfidante: `Gli sfidanti non puntano`; se aperte e non ho puntato: scelta sfidante (due pulsanti), campo "Bracciate" (numero), testo `Hai 🪙 N bracciate`, pulsante "Punta"; errori dal server mostrati.
- Standings: terza scheda "Re delle scommesse" con `🪙 N`.
- [ ] **Step 1: Test:** sfidante vede "Gli sfidanti non puntano" e nessun pulsante "Punta"; altro compagno sceglie Squalo, 20 → `placeBet('c1','pA',20)`; errore `Non hai abbastanza bracciate` mostrato; totali per sfidante; dopo aver puntato il modulo sparisce; sfida completata mostra `+15`; scheda "Re delle scommesse" ordinata.
- [ ] **Step 2–4:** FAIL → implementa → PASS.
- [ ] **Step 5:** Commit `feat(ui): scommesse con bracciate`.

### Task 7: Verifica finale

- [ ] **Step 1:** `npm run build` ok; build con `VITE_FAKE_API=1` + Playwright iPhone 13: creazione profilo con livello e anteprima cartoon (foto di prova generata), Home con pannello scommesse, tre classifiche; 0 errori in console.
- [ ] **Step 2:** `SETUP.md`: passo 4 include `0005_levels_bets.sql` dopo `0003`.
- [ ] **Step 3:** Commit `docs: setup aggiornato`.
