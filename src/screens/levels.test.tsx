import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { api } from '../lib/api';
import ChallengeCard from '../components/ChallengeCard';
import Reveal from '../components/Reveal';
import Admin from './Admin';
import Team from './Team';
import LevelBadge from '../components/LevelBadge';
import { feedRow } from '../test-fixtures';

vi.mock('../lib/api', () => ({
  api: {
    photoUrl: vi.fn(async (p: string) => `https://img/${p}`),
    adminCheck: vi.fn(async () => true),
    listPlayers: vi.fn(),
    adminSetLevel: vi.fn(async () => {}),
  },
}));
vi.mock('../lib/push', () => ({ enablePush: vi.fn(), pushState: vi.fn(() => 'off') }));
const m = vi.mocked(api);
beforeEach(() => {
  vi.clearAllMocks();
  m.listPlayers.mockResolvedValue([
    { id: 'a', nickname: 'Alfa', photo_path: 'x', level: 0 },
    { id: 'b', nickname: 'Beta', photo_path: 'y', level: 3 },
  ]);
});

test('level badge', () => {
  render(<LevelBadge level={3} />);
  expect(screen.getByText('🚅 Freccia Rossa')).toBeInTheDocument();
});

test('challenge card and reveal show levels', () => {
  const c = feedRow({ p1_level: 3, p2_level: 0 });
  const { unmount } = render(<ChallengeCard c={c} me="x" onRespond={vi.fn()} onSaveTimes={vi.fn()} />);
  expect(screen.getByText('🚅 Freccia Rossa')).toBeInTheDocument();
  expect(screen.getByText('🚃 104')).toBeInTheDocument();
  unmount();
  render(<Reveal c={c} onDone={vi.fn()} />);
  expect(screen.getByText('🚅 Freccia Rossa')).toBeInTheDocument();
});

test('team shows levels and no level choice when editing', async () => {
  render(<Team me="a" />);
  expect(await screen.findByText('🚃 104')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Modifica il mio profilo' }));
  expect(screen.queryByRole('radio', { name: '🚄 Intercity' })).not.toBeInTheDocument();
  expect(screen.getByText(/Il livello lo cambia l'admin/)).toBeInTheDocument();
});

test('admin changes a level', async () => {
  render(<Admin onClose={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Codice admin'), 'ADMIN');
  await userEvent.click(screen.getByRole('button', { name: 'Entra' }));
  await userEvent.selectOptions(await screen.findByLabelText('Livello di Alfa'), '3');
  expect(m.adminSetLevel).toHaveBeenCalledWith('ADMIN', 'a', 3);
});
