# Sfide Nuoto: livelli, foto cartoon, scommesse

Data: 2026-12-04. Estende `docs/design.md`, che resta valido dove qui non si dice altro.

## Perché

La squadra vuole sfide più equilibrate, un'app più divertente da guardare e un motivo per seguire la sfida anche per chi non gareggia. Tutto deve restare **un gioco per ridere e scherzare**: niente soldi veri, niente dati personali che non servono, nessun pericolo nell'usare l'app.

## Obiettivi

1. **Livelli ferroviari**, dal più lento al più veloce: **104**, **Regionale**, **Intercity**, **Freccia Rossa**.
2. **Abbinamenti equilibrati**: l'estrazione preferisce compagni di livello uguale o vicino.
3. **Bonus** a chi batte un compagno di livello più alto.
4. **Foto cartoonate**: la foto diventa un "fumetto" prima di lasciare il telefono.
5. **Scommesse con gettoni finti** ("bracciate") su ogni sfida, con una terza classifica.
6. **Avviso privacy** nella creazione del profilo.

## Non-obiettivi e anti-obiettivi

- **Mai soldi veri**: le bracciate non si comprano, non si vendono e non valgono niente fuori dall'app. Niente collegamenti a pagamenti.
- La foto vera non viene mai caricata e non viene mandata a servizi esterni (niente intelligenza artificiale di terze parti).
- Nessun nuovo dato personale: il livello è l'unico dato nuovo.
- Il livello non deve diventare un modo per barare (abbassarselo per prendere più punti).

## Approcci considerati

**Foto cartoon**

| | Approccio | Pro | Contro |
|---|---|---|---|
| **Scelto** | Effetto fumetto calcolato sul telefono (colori ridotti + contorni neri) | Gratis, privato: la foto vera non esce dal telefono | Effetto "filtro fumetto", non un vero disegno |
| Scartato | Servizio di intelligenza artificiale esterno | Risultato più "da cartone animato" | Manda la faccia a un'azienda esterna, spesso a pagamento: contro l'obiettivo "nessun pericolo" |

**Scommesse**

| | Approccio | Pro | Contro |
|---|---|---|---|
| **Scelto** | Gettoni finti (bracciate) con classifica | Divertente, nessun rischio legale o economico | Nessuno per lo scopo della squadra |
| Scartato | Soldi veri | — | Regolato per legge in Italia, rischioso, contro lo spirito del gioco |

Il resto si costruisce sull'architettura esistente (logica nel database, app web installabile): non ci sono alternative sensate.

## Decisioni dell'utente

- Livelli: 104, Regionale, Intercity, Freccia Rossa.
- Il livello serve **sia** per abbinare le sfide **sia** per dare un vantaggio in classifica.
- Foto cartoonate.
- Sezione scommesse: dopo l'estrazione tutti possono puntare sugli sfidanti; gli sfidanti non puntano.
- Le scommesse sono un gioco con gettoni finti (proposta accettata: "deve essere tutto un gioco").
- Proposte accettate con "ok": ordine dei livelli, abbinamento per livelli vicini, bonus +1 per livello di differenza, livello modificabile solo dall'admin, effetto cartoon sul telefono.

## Come funziona

### Livelli
- Il livello si sceglie **quando si crea il profilo** ed è obbligatorio. Icone: 🚃 104, 🚆 Regionale, 🚄 Intercity, 🚅 Freccia Rossa.
- Il livello appare sotto il nickname in sfida, rivelazione, classifiche e squadra.
- **Dopo la creazione lo cambia solo l'admin** (Area admin → Cambia livello).
- Chi ha già un profilo senza livello riceve "Regionale" *(scelta di Claude; l'app non è ancora in uso, quindi non tocca nessuno)*.

### Abbinamento
- Il primo sfidante si estrae con la rotazione di oggi.
- Il secondo si estrae con la rotazione moltiplicata per un **fattore livello** *(valori scelti da Claude)*: stesso livello ×4, distanza 1 ×2, distanza 2 ×0,5, distanza 3 ×0,25.
- Nessuno è escluso per il livello, quindi la sfida c'è sempre. Resta la regola "mai la stessa coppia della settimana prima".
- Il sostituto si estrae con lo stesso fattore rispetto a chi è già in sfida.

### Bonus in classifica ("Re delle sfide")
- Vittoria 3 punti, più **1 punto per ogni livello di differenza** se il vincitore ha il livello più basso. Esempio: un 104 che batte un Freccia Rossa prende 6 punti.
- Pareggio 1 punto a testa, sconfitta 0, come prima.
- Conta il livello **al momento della sfida**, salvato con la sfida: se l'admin cambia un livello, i risultati passati non cambiano *(scelta di Claude)*.
- A parità: punti, poi vittorie, poi miglior tempo (come prima).

### Foto cartoon
- Dopo aver scelto la foto, il telefono la ritaglia (512 px) e applica l'effetto fumetto: ammorbidisce, riduce i colori a poche tinte piene e aggiunge contorni scuri.
- Si vede l'**anteprima cartoon** prima di confermare. Viene caricata solo la versione cartoon.
- Vale sia per il nuovo profilo sia per "Modifica il mio profilo".

### Avviso privacy
Nella creazione del profilo: "Usa un soprannome, non il tuo nome e cognome. La foto diventa un cartone e la vede solo la squadra."

### Scommesse (bracciate 🪙)
- Ognuno parte con **100 bracciate**. A ogni estrazione settimanale tutti i compagni attivi ricevono **+10** *(valori scelti da Claude)*, così anche chi resta a zero può tornare in gioco.
- **Chi punta**: tutti i compagni tranne i due sfidanti.
- **Quando si punta**: dall'uscita della sfida fino all'inserimento dei tempi *(scelta di Claude: semplice. Tecnicamente qualcuno a bordo vasca potrebbe puntare dopo aver visto la gara, prima che vengano scritti i tempi: è un gioco tra amici)*.
- **Come**: si sceglie uno dei due sfidanti e quante bracciate puntare (da 1 a tutto il saldo). **Una puntata per sfida**, che non si cambia più.
- **Gli sfidanti non puntano** sulla propria sfida (decisione dell'utente). Se chi ha già puntato viene estratto come sostituto, la sua puntata gli viene restituita *(scelta di Claude)*.
- In sfida si vede quanto è stato puntato in totale su ciascuno e chi ha puntato.
- **Vincite**: chi ha indovinato si riprende la puntata e si divide le bracciate di chi ha sbagliato, in proporzione a quanto ha puntato (arrotondando per difetto; gli avanzi si perdono nella piscina 🌊).
- **Rimborsi** a tutti in caso di: pareggio, sfida saltata, oppure (solo per chi aveva puntato su di lui) sfidante sostituito.
- **Tempi corretti dopo**: le vincite si ricalcolano con i nuovi tempi.
- **Compagno tolto dalla squadra**: le sue puntate aperte gli vengono restituite e lui esce dalla classifica.
- Nuova scheda in Classifiche: **"Re delle scommesse"**, ordinata per bracciate.

### Schermate toccate
- Profilo: scelta del livello, anteprima cartoon, avviso privacy.
- Sfida (Home): livelli degli sfidanti, riquadro "Scommesse" con le quote e il pulsante "Punta".
- Classifiche: terza scheda "Re delle scommesse"; il punteggio include i bonus.
- Squadra: livello sotto ogni nickname. Area admin: "Cambia livello".
- Rivelazione: livelli sotto i nickname.

## Lasciato a chi costruisce
- Algoritmo preciso dell'effetto fumetto, purché giri bene su telefono (sotto ~1 s) e dia colori pieni con contorni.
- Grafica del riquadro scommesse.
