# Sfide Nuoto: documento di progetto

Data: 2026-12-04

## Perché

Un gruppo di compagni di nuoto ha deciso di sfidarsi almeno una volta a settimana. Serve un'app che tutti possano avere sul telefono: ognuno ha un profilo con foto e nickname, e l'app convoca **a sorpresa** due compagni per la sfida della settimana. Dopo la gara si segnano i tempi e il vincitore, e le classifiche tengono vivo il gioco.

Il successo si misura così: la squadra la usa davvero ogni settimana, l'estrazione è un piccolo evento divertente e la classifica fa venire voglia di vincere la prossima.

## Obiettivi

- Profilo per ogni compagno: **foto + nickname**.
- **Estrazione automatica settimanale** di due compagni, con una "rivelazione" ad effetto (le due foto una contro l'altra).
- La gara è **sempre 50 stile libero**.
- Inserimento dei **due tempi** dopo la gara; il vincitore lo calcola l'app (tempo più basso).
- **Due classifiche**:
  - **Re delle sfide**: punti dalle sfide.
  - **Più veloci**: miglior tempo personale sui 50 stile.
- **Archivio** delle sfide passate (settimana, sfidanti, tempi, vincitore).

## Non-obiettivi

- Niente pubblicazione su App Store / Google Play.
- Niente altre distanze o altri stili.
- Niente chat, commenti o social: si parla già nel gruppo WhatsApp.
- Niente gestione di più squadre: una squadra sola.

## Anti-obiettivi (cose che lo farebbero fallire anche se funziona)

- Registrazione complicata: se entrare richiede più di un minuto, metà squadra non lo fa.
- Estrazione che chiama sempre gli stessi: il gioco perde senso.
- Dati diversi su telefoni diversi: tutti devono vedere la stessa classifica.

## Approcci considerati

| | Approccio | Pro | Contro |
|---|---|---|---|
| **A (scelto)** | App web installabile (PWA) + database online gratuito | Gratis, iPhone e Android, link nel gruppo WhatsApp, "Aggiungi a schermata Home", aggiornamenti immediati | Non è negli store; notifiche push su iPhone da attivare a mano |
| B | App nativa negli store | Si scarica dagli store, notifiche più affidabili | 99 €/anno Apple, revisioni di giorni, molto più lavoro |

Scartata anche l'idea di ospitarla come pagina dentro Claude: la vedrebbero solo persone con un account nella stessa organizzazione, quindi non va bene per una squadra.

Scelta dell'utente: **A**.

## Decisioni dell'utente

- Tutti i compagni partecipano sempre, nessuna iscrizione settimanale.
- L'app sceglie a sorpresa due compagni.
- Gara: sempre 50 stile libero.
- Si registrano i tempi e il vincitore; c'è una classifica.
- Due classifiche: per vittorie/punti e per miglior tempo.
- Approccio A.
- Estrazione automatica, in un giorno e a un'ora casuali ogni settimana.
- I convocati devono confermare; se uno rifiuta o non risponde si estrae un sostituto.
- Chiunque della squadra può inserire i tempi, e l'app salva chi li ha inseriti (proposta accettata).

## Come funziona

### Entrare nell'app
- Il link si manda nel gruppo WhatsApp. Alla prima apertura una schermata spiega come aggiungerla alla Home (istruzioni diverse per iPhone e Android).
- **Accesso con codice squadra** *(scelta di Claude)*: si inserisce un codice segreto condiviso nel gruppo (es. `DELFINI24`), poi si crea il profilo (foto + nickname) oppure si sceglie il proprio se esiste già. Il telefono ricorda chi sei. Niente email né password. Motivo: è l'accesso più veloce, e tra compagni non serve di più. Chi non ha il codice non vede né modifica niente.
- La foto si scatta o si sceglie dalla galleria, viene ritagliata quadrata e rimpicciolita (circa 512 px) prima del caricamento.
- Ognuno può cambiare la propria foto e il proprio nickname. I nickname devono essere unici.
- **Amministratore** *(scelta di Claude)*: chi crea l'app (l'utente) ha un codice admin a parte. Con quello può togliere chi lascia la squadra (i suoi risultati restano nell'archivio), cambiare il codice squadra e lanciare a mano un'estrazione se quella automatica non è partita.

### Estrazione settimanale
- Parte in automatico **in un giorno e a un'ora casuali** di ogni settimana (decisione dell'utente), così nessuno se l'aspetta. Il momento si sceglie a caso all'inizio di ogni settimana (lunedì–domenica) e resta segreto. Cade solo tra le 8:00 e le 21:00, ora italiana *(fascia scelta da Claude, per non convocare nessuno in piena notte)*.
- Si estrae **una coppia** a settimana.
- **Rotazione** *(scelta di Claude)*: ogni compagno ha un peso che cresce con le settimane passate dall'ultima estrazione (mai estratto = peso massimo). Si estraggono due persone in proporzione al peso. Non si ripete la stessa coppia della settimana precedente. Con meno di 2 compagni l'estrazione non parte.
- Chi apre l'app dopo l'estrazione e non l'ha ancora vista trova la **rivelazione**: animazione breve, poi le due foto con i nickname e "VS" in mezzo, "50 stile libero".
- La sfida della settimana resta in evidenza nella Home finché non si inseriscono i tempi.

### Conferma dei convocati
- I due convocati vedono la sfida con i pulsanti **"Accetto"** e **"Rifiuto"**; tutti gli altri vedono "in attesa di conferma" (decisione dell'utente).
- La sfida diventa **ufficiale** solo quando tutti e due hanno accettato. Solo allora si possono inserire i tempi.
- Ogni convocato ha **48 ore** per rispondere *(durata proposta da Claude, l'utente non ha obiettato)*.
- Se uno **rifiuta** o **non risponde entro 48 ore**, si estrae **un sostituto** al suo posto (decisione dell'utente). Chi ha già accettato resta in gara. Chi rifiuta non perde punti.
- Il sostituto si estrae con le stesse regole di rotazione, escludendo l'altro sfidante e chi ha già rifiutato o non ha risposto per questa sfida. Anche il sostituto ha 48 ore per confermare, e il suo arrivo si annuncia con una nuova rivelazione e una notifica *(scelte di Claude)*.
- Se non resta nessuno da estrarre, o se arriva l'estrazione della settimana dopo prima che la coppia sia confermata, la sfida diventa **"saltata"** e compare così nell'archivio, senza punti per nessuno *(scelta di Claude)*.
- Accettare o rifiutare non cambia il peso nella rotazione: conta l'estrazione *(scelta di Claude)*.
- Se una sfida non viene nuotata entro la settimana resta "da disputare" nell'archivio e si possono ancora inserire i tempi. L'estrazione successiva parte comunque *(scelta di Claude)*.

### Notifiche (opzionali)
- Un pulsante "Avvisami quando c'è l'estrazione" attiva le notifiche push. Su iPhone funziona solo se l'app è stata aggiunta alla Home; l'app lo spiega. Se le notifiche non sono attive, ci si basa sul gruppo WhatsApp e sulla rivelazione all'apertura.

### Inserire i tempi
- Dalla sfida aperta: due campi tempo nel formato `ss,cc` (es. `31,45`), anche con i minuti se servono (`1:02,30`).
- Il vincitore è chi ha il tempo più basso. A tempi uguali è **pareggio**.
- Chiunque con accesso può inserire o correggere i tempi; l'app mostra "inserito da X".

### Classifiche
- **Re delle sfide** *(punteggio scelto da Claude)*: vittoria 3 punti, pareggio 1 punto a testa, sconfitta 0. A parità di punti vince chi ha più vittorie, poi chi ha il miglior tempo. Si vedono anche sfide disputate e vittorie.
- **Più veloci**: miglior tempo di ognuno sui 50 stile tra tutte le sfide. Chi non ha ancora un tempo compare in fondo con "—".
- Le classifiche sono di sempre, senza stagioni *(scelta di Claude; le stagioni si possono aggiungere dopo)*.

### Schermate
1. **Home**: sfida della settimana (o rivelazione), pulsante "Inserisci tempi".
2. **Classifiche**: due schede, "Re delle sfide" e "Più veloci".
3. **Archivio**: elenco delle sfide passate.
4. **Squadra**: tutti i profili; il proprio si può modificare.

Bozza della Home:
```
┌──────────────────────────────┐
│   SFIDA DELLA SETTIMANA      │
│   50 stile libero            │
│                              │
│   [foto]   VS   [foto]       │
│   Squalo        Tritone      │
│                              │
│   [ Inserisci tempi ]        │
├──────────────────────────────┤
│ Home  Classifiche Archivio Squadra │
└──────────────────────────────┘
```

## Vincoli

- Deve funzionare bene su telefono (prima di tutto iPhone Safari e Chrome Android), in italiano.
- Costo zero: piani gratuiti di database e hosting.
- Squadra piccola (decine di persone, non migliaia).
- L'utente dovrà creare (gratis) un account sul servizio di database e su quello di hosting, perché l'app deve stare online a nome suo. Claude prepara tutto e scrive i passaggi.

## Scelte tecniche *(scelte di Claude)*

- **Database, archivio foto e funzione dell'estrazione**: Supabase (piano gratuito), perché offre database, archivio file e operazioni programmate in un unico servizio.
- **Estrazione**: funzione lato server programmata ogni lunedì, così non dipende da nessun telefono.
- **Frontend**: PWA con React + Vite, servita da un hosting statico gratuito (Netlify o simili).
- **Sicurezza**: il codice squadra si verifica sul server; i dati si leggono e si scrivono solo dopo averlo superato.

## Lasciato a chi costruisce

- Grafica e animazione della rivelazione (tema acqua/piscina, colori vivaci).
- Struttura delle tabelle e dettagli dell'algoritmo dei pesi, nel rispetto delle regole sopra.
- Testi delle istruzioni "Aggiungi a schermata Home".
