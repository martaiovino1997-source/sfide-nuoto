import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api';
import { installPlatform, isStandalone } from './lib/platform';
import Join from './screens/Join';
import ProfileSetup from './screens/ProfileSetup';
import InstallHelp from './screens/InstallHelp';
import Shell from './Shell';

type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'join' } | { kind: 'profile' } | { kind: 'app'; me: string };

export default function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const platform = installPlatform(navigator.userAgent, isStandalone());
  const [showInstall, setShowInstall] = useState(platform !== 'installed' && !localStorage.getItem('installHelpSeen'));

  const refresh = useCallback(async () => {
    try {
      await api.ensureSession();
      if (!(await api.isMember())) return setState({ kind: 'join' });
      const me = await api.myPlayerId();
      setState(me ? { kind: 'app', me } : { kind: 'profile' });
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <>
      {state.kind === 'loading' && <main className="screen center"><div className="logo spin">🏊</div></main>}
      {state.kind === 'error' && (
        <main className="screen center">
          <p className="error">{state.message}</p>
          <button className="btn primary" onClick={refresh}>Riprova</button>
        </main>
      )}
      {state.kind === 'join' && <Join onJoined={refresh} />}
      {state.kind === 'profile' && <ProfileSetup onDone={refresh} />}
      {state.kind === 'app' && <Shell me={state.me} onSignedOut={refresh} />}
      {showInstall && (
        <InstallHelp
          platform={platform}
          onClose={() => {
            localStorage.setItem('installHelpSeen', '1');
            setShowInstall(false);
          }}
        />
      )}
    </>
  );
}
