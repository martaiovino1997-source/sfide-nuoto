import { useState } from 'react';
import TabBar, { type Tab } from './components/TabBar';
import Home from './screens/Home';

export default function Shell({ me }: { me: string; onSignedOut: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  return (
    <>
      {tab === 'home' && <Home me={me} />}
      <TabBar tab={tab} onChange={setTab} />
    </>
  );
}
