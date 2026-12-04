import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { currentChallenge, markSeen, unseenSlots } from '../lib/challenge';
import type { FeedRow } from '../lib/types';
import ChallengeCard from '../components/ChallengeCard';
import Reveal from '../components/Reveal';
import BetPanel from '../components/BetPanel';

export default function Home({ me }: { me: string }) {
  const [current, setCurrent] = useState<FeedRow | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [reveal, setReveal] = useState(false);

  const load = useCallback(async () => {
    try {
      const c = currentChallenge(await api.feed(1));
      setCurrent(c);
      setError('');
      if (c && c.status === 'pending' && unseenSlots(c).length > 0) setReveal(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

  return (
    <main className="screen">
      <h1>Ciao! 👋</h1>
      {error && <p className="error">{error}</p>}
      {current === null && (
        <div className="empty">
          <div className="big">🌊</div>
          <p>Nessuna sfida in corso: la prossima estrazione arriverà a sorpresa!</p>
        </div>
      )}
      {current && (
        <ChallengeCard
          c={current}
          me={me}
          onRespond={async (accept) => {
            await api.respond(current.id, accept);
            await load();
          }}
          onSaveTimes={async (t1, t2) => {
            await api.submitTimes(current.id, t1, t2);
            await load();
          }}
        />
      )}
      {current && current.status !== 'skipped' && <BetPanel c={current} me={me} />}
      {current && reveal && (
        <Reveal
          c={current}
          onDone={() => {
            markSeen(unseenSlots(current));
            setReveal(false);
          }}
        />
      )}
    </main>
  );
}
