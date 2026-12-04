import type { InstallPlatform } from '../lib/platform';

export default function InstallHelp({ platform, onClose }: { platform: InstallPlatform; onClose: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-label="Installa l'app">
      <div className="sheet">
        <h2>Mettila sulla schermata Home</h2>
        {platform === 'ios' && (
          <ol>
            <li>Apri questa pagina con <b>Safari</b>.</li>
            <li>Tocca il pulsante <b>Condividi</b> (il quadrato con la freccia in su).</li>
            <li>Scorri e scegli <b>Aggiungi a Home</b>.</li>
            <li>Apri Sfide Nuoto dall'icona: così ricevi anche le notifiche.</li>
          </ol>
        )}
        {platform === 'android' && (
          <ol>
            <li>Apri questa pagina con <b>Chrome</b>.</li>
            <li>Tocca il menu <b>⋮</b> in alto a destra.</li>
            <li>Scegli <b>Installa app</b> (o "Aggiungi a schermata Home").</li>
          </ol>
        )}
        {platform === 'other' && <p>Apri questo link dal telefono per installare l'app.</p>}
        <button className="btn primary" onClick={onClose}>
          Ho capito
        </button>
      </div>
    </div>
  );
}
