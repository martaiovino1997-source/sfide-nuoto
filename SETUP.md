# Sfide Nuoto: come metterla online

Ti servono circa 30–40 minuti, una volta sola. Tutto è gratis.
Userai due servizi:

- **Supabase** conserva profili, sfide e classifiche, e fa partire l'estrazione a sorpresa.
- **GitHub** conserva il codice e pubblica l'app (GitHub Pages) su un indirizzo web da mandare nel gruppo WhatsApp.

---

## 1. Crea il progetto Supabase

1. Vai su <https://supabase.com>, clicca **Start your project** e registrati (va bene anche con GitHub o Google).
2. Clicca **New project**:
   - Nome: `sfide-nuoto`
   - Password del database: generala e salvala da qualche parte
   - Regione: **Central EU (Frankfurt)**, o comunque una in Europa
3. Aspetta un paio di minuti che il progetto sia pronto.

## 2. Attiva l'accesso senza password

**Authentication → Sign In / Providers**: attiva **Allow anonymous sign-ins** e salva.
L'app usa un accesso "anonimo" per riconoscere il telefono. Chi entra nella squadra lo decide il codice squadra.

## 3. Attiva le estensioni

**Database → Extensions**: cerca e attiva **pg_cron** e **pg_net**.

## 4. Crea il database

Apri **SQL Editor**. Due query, in quest'ordine:

1. **New query** → incolla tutto il contenuto di `supabase/database.sql` → **Run**. Deve comparire "Success. No rows returned". Il file contiene tutto il database (0001, 0002, 0003, 0005 e 0006 insieme); se qualcosa va storto non viene salvato niente.
2. **New query** → incolla il contenuto di `supabase/seed.sql`, ma **prima di eseguirlo** sostituisci
   - `CAMBIAMI-SQUADRA` con il codice da dare ai compagni (es. `DELFINI24`)
   - `CAMBIAMI-ADMIN` con un codice segreto solo tuo (es. una password lunga)

   poi **Run**. Non salvare mai su GitHub la versione con i tuoi codici.

Lo `0004` si esegue più avanti, al passo 7.

Il codice squadra lo potrai cambiare anche dopo, dall'app (Squadra → Area admin).

## 5. Le chiavi che ti servono

In **Project Settings → API** (o **API Keys**) trovi:

- **Project URL**, tipo `https://abcdefgh.supabase.co`
- **anon / public key**: si può mettere nell'app senza problemi

(Non ti serve la service_role / secret key: la funzione delle notifiche la riceve da sola da Supabase.)

## 6. Notifiche push

1. Genera le chiavi delle notifiche. Su un computer con Node.js installato, dalla cartella del progetto:
   ```bash
   node scripts/vapid-keys.mjs
   ```
   Il comando stampa tre valori: un JSON lungo (1), una stringa corta (2) e un secret (3).
2. **Edge Functions → Secrets**: aggiungi
   - `VAPID_KEYS_JSON` = il JSON lungo (1)
   - `VAPID_CONTACT` = `mailto:` seguito dalla tua email (es. `mailto:mario@esempio.it`)
   - `PUSH_CRON_SECRET` = il secret (3)
3. **Edge Functions → Deploy a new function → Via Editor**:
   - nome: `send-push`
   - incolla il contenuto di `supabase/functions/send-push/index.ts`
   - nelle impostazioni della funzione **disattiva "Verify JWT"**: il controllo lo fa già la funzione
   - **Deploy**

## 7. Accendi l'estrazione automatica

Torna in **SQL Editor** e apri `migrations/0004_platform.sql`. Sostituisci:

- `TUO-PROGETTO` con la parte iniziale del tuo Project URL (es. `abcdefgh`)
- `IL-TUO-PUSH-SECRET` con il secret (3) del passo 6

Poi **Run**. Se sbagli qualcosa puoi correggere ed eseguirlo di nuovo. Da questo momento ogni 5 minuti il server controlla se è il momento dell'estrazione. Il momento resta segreto anche a te.

## 8. Pubblica l'app su GitHub Pages

Ti servono tre valori: **Project URL**, **anon key** e la **stringa corta (2)** delle notifiche.

1. Su GitHub crea un repository (anche privato va bene se hai GitHub Pro; altrimenti pubblico: dentro c'è solo il codice, nessun dato dei compagni). Nome consigliato: `sfide-nuoto`.
2. Carica il progetto nel repository (se Claude ha accesso al tuo GitHub lo fa lui).
3. Nel repository: **Settings → Secrets and variables → Actions → Variables → New repository variable**, e aggiungi:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon key
   - `VITE_VAPID_PUBLIC_KEY` = stringa corta (2)
4. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. **Actions → Pubblica su GitHub Pages → Run workflow** (poi riparte da solo a ogni aggiornamento del ramo `main`).
6. Dopo un paio di minuti l'app è su `https://TUO-NOME-GITHUB.github.io/sfide-nuoto/`.

## 9. Prova e manda il link

1. Apri l'indirizzo dell'app dal tuo telefono, segui le istruzioni per aggiungerla alla Home, entra con il codice e crea il tuo profilo.
2. Finché in squadra ci sono meno di 2 compagni l'estrazione aspetta. Quando sono almeno 2, se il momento segreto di questa settimana è già passato, l'estrazione parte entro 5 minuti.
3. Se vuoi partire subito, usa **Squadra → Area admin → Estrai adesso**: sostituisce l'estrazione segreta di questa settimana (funziona solo se questa settimana non c'è ancora una sfida).

Messaggio pronto per il gruppo:

> 🏊 È arrivata **Sfide Nuoto**! Ogni settimana l'app convoca a sorpresa due di noi per un 50 stile libero.
> 1. Apri questo link dal telefono: https://TUO-NOME-GITHUB.github.io/sfide-nuoto/
> 2. Aggiungila alla schermata Home (l'app ti spiega come)
> 3. Codice squadra: **DELFINI24**
> 4. Scegli la tua icona e il nickname, e attiva le notifiche da "Squadra" 🔔

---

## Domande rapide

- **Un compagno cambia telefono?** Entra con il codice squadra e tocca "Sono già in squadra", poi sceglie il suo profilo.
- **Uno lascia la squadra?** Squadra → Area admin → Togli. I suoi risultati restano nell'archivio.
- **Il codice squadra è finito in giro?** Cambialo dall'Area admin. Chi è già dentro resta dentro.
- **Le notifiche non arrivano su iPhone?** Funzionano solo se l'app è stata aggiunta alla Home e viene aperta dall'icona (iOS 16.4 o successivo).
