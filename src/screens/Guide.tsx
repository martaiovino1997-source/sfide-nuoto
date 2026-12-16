import { LEVELS } from '../lib/levels';

/** Istruzioni dell'app: mostrate da sole la prima volta, poi sempre nella scheda "Regole". */
export default function Guide({ onDone }: { onDone?: () => void }) {
  return (
    <main className="screen guide">
      <h1>Come funziona</h1>
      <section className="card">
        <h2>🎲 L'estrazione a sorpresa</h2>
        <p>
          Ogni settimana, in un giorno e a un'ora che nessuno conosce, l'app convoca <b>due compagni</b> per un{' '}
          <b>50 stile libero</b>. Ti arriva una notifica: attivale da <b>Squadra → 🔔</b>.
        </p>
      </section>
      <section className="card">
        <h2>✅ Accetta la sfida</h2>
        <p>
          Se vieni estratto, conferma da <b>Sfida</b> entro <b>48 ore</b>. Se rifiuti o non rispondi, l'app estrae
          un sostituto.
        </p>
      </section>
      <section className="card">
        <h2>⏱️ La gara</h2>
        <p>
          Dopo la gara chiunque della squadra scrive i due tempi in <b>Sfida</b>. Se c'è un errore si corregge
          dall'<b>Archivio</b>.
        </p>
      </section>
      <section className="card">
        <h2>🚆 I livelli</h2>
        <p>{LEVELS.map((l) => `${l.icon} ${l.name}`).join(' · ')}</p>
        <p>
          L'estrazione preferisce compagni di livello vicino. Il tuo livello lo cambi da{' '}
          <b>Squadra → Modifica il mio profilo</b>.
        </p>
      </section>
      <section className="card">
        <h2>🏆 Punti e classifiche</h2>
        <p>
          Vittoria <b>3 punti</b>, più <b>1 punto per ogni livello</b> di differenza se batti un compagno di
          livello più alto. Pareggio 1 punto, sconfitta 0.
        </p>
        <p>
          Tre classifiche: <b>Re delle sfide</b> (punti), <b>Più veloci</b> (miglior tempo) e{' '}
          <b>Re delle scommesse</b> (bracciate).
        </p>
      </section>
      <section className="card">
        <h2>🪙 Le scommesse</h2>
        <p>
          Si gioca con le <b>bracciate</b>, gettoni finti: niente soldi veri. Parti con 100 e a ogni estrazione ne
          ricevi altre 10.
        </p>
        <p>
          Dopo l'estrazione e fino a quando non vengono scritti i tempi, punta su uno dei due sfidanti: una puntata
          per sfida. <b>Gli sfidanti non puntano.</b> Chi indovina si riprende la puntata e si divide quelle di chi
          ha sbagliato. Con un pareggio, o se uno sfidante viene sostituito, le puntate tornano indietro.
        </p>
      </section>
      <section className="card">
        <h2>🔒 Niente dati personali</h2>
        <p>
          Usa un soprannome e scegli un'icona: niente nome e cognome, niente foto. Vede tutto solo chi ha il codice
          squadra.
        </p>
      </section>
      {onDone && (
        <button className="btn primary" onClick={onDone}>
          Ho capito, iniziamo!
        </button>
      )}
    </main>
  );
}
