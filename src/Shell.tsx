import { useState } from 'react';
import TabBar, { type Tab } from './components/TabBar';
import Home from './screens/Home';
import Standings from './screens/Standings';
import Archive from './screens/Archive';
import Team from './screens/Team';

export default function Shell({ me }: { me: string }) {
  const [tab, setTab] = useState<Tab>('home');
  return (
    <>
      {tab === 'home' && <Home me={me} />}
      {tab === 'standings' && <Standings me={me} />}
      {tab === 'archive' && <Archive />}
      {tab === 'team' && <Team me={me} />}
      <TabBar tab={tab} onChange={setTab} />
    </>
  );
}
