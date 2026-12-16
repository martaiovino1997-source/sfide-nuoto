export type Tab = 'home' | 'standings' | 'archive' | 'team' | 'guide';

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'home', icon: '🏊', label: 'Sfida' },
  { id: 'standings', icon: '🏆', label: 'Classifiche' },
  { id: 'archive', icon: '📜', label: 'Archivio' },
  { id: 'team', icon: '👥', label: 'Squadra' },
  { id: 'guide', icon: '📖', label: 'Regole' },
];

export default function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar">
      {TABS.map((t) => (
        <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => onChange(t.id)}>
          <span aria-hidden>{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
