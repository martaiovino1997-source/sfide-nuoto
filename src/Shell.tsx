import { useState } from 'react';
import TabBar, { type Tab } from './components/TabBar';
import Home from './screens/Home';
import Standings from './screens/Standings';
import Archive from './screens/Archive';
import Team from './screens/Team';
import Guide from './screens/Guide';

export default function Shell({ me }: { me: string }) {
  const [tab, setTab] = useState<Tab>('home');
  const [firstTime, setFirstTime] = useState(!localStorage.getItem('guideSeen'));
  if (firstTime)
    return (
      <Guide
        onDone={() => {
          localStorage.setItem('guideSeen', '1');
          setFirstTime(false);
        }}
      />
    );
  return (
    <>
      {tab === 'home' && <Home me={me} />}
      {tab === 'standings' && <Standings me={me} />}
      {tab === 'archive' && <Archive />}
      {tab === 'team' && <Team me={me} />}
      {tab === 'guide' && <Guide />}
      <TabBar tab={tab} onChange={setTab} />
    </>
  );
}
