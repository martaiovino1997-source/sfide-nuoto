import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { api } from '../lib/api';
import Standings from './Standings';
import Archive from './Archive';
import Team from './Team';
import Admin from './Admin';
import { feedRow } from '../test-fixtures';

vi.mock('../lib/api', () => ({
  api: {
    standingsPoints: vi.fn(),
    standingsFastest: vi.fn(),
    standingsCoins: vi.fn(async () => []),
    feed: vi.fn(),
    listPlayers: vi.fn(),
    updateProfile: vi.fn(),
    adminCheck: vi.fn(),
    adminRemovePlayer: vi.fn(async () => {}),
    adminSetTeamCode: vi.fn(async () => {}),
    adminDrawNow: vi.fn(async () => {}),
    submitTimes: vi.fn(async () => {}),
    photoUrl: vi.fn(async (p: string) => `https://img/${p}`),
  },
}));
vi.mock('../lib/push', () => ({ enablePush: vi.fn(async () => 'ok'), pushState: vi.fn(() => 'off') }));
const m = vi.mocked(api);
beforeEach(() => vi.clearAllMocks());

const pts = (rank: number, nickname: string, points: number, wins = 0, draws = 0, losses = 0) => ({
  player_id: nickname, nickname, photo_path: 'x.jpg', level: 1, played: wins + draws + losses, wins, draws, losses, points, best_cs: null, rank,
});

test('points standings with medals and V-P-S', async () => {
  m.standingsPoints.mockResolvedValue([pts(1, 'Gamma', 4, 1, 1, 0), pts(2, 'Alfa', 3, 1, 0, 1), pts(3, 'Beta', 1, 0, 1, 1), pts(4, 'Delta', 0)]);
  m.standingsFastest.mockResolvedValue([]);
  render(<Standings me="Alfa" />);
  const rows = await screen.findAllByRole('listitem');
  expect(rows).toHaveLength(4);
  expect(within(rows[0]).getByText('🥇')).toBeInTheDocument();
  expect(within(rows[0]).getByText('Gamma')).toBeInTheDocument();
  expect(within(rows[0]).getByText('4 pt')).toBeInTheDocument();
  expect(within(rows[0]).getByText('1V · 1P · 0S')).toBeInTheDocument();
  expect(within(rows[2]).getByText('🥉')).toBeInTheDocument();
  expect(within(rows[3]).getByText('4')).toBeInTheDocument();
});

test('fastest standings show dash for no time', async () => {
  m.standingsPoints.mockResolvedValue([]);
  m.standingsFastest.mockResolvedValue([
    { player_id: 'a', nickname: 'Alfa', photo_path: 'x', level: 1, best_cs: 2800, rank: 1 },
    { player_id: 'c', nickname: 'Gamma', photo_path: 'x', level: 1, best_cs: null, rank: null },
  ]);
  render(<Standings me="a" />);
  await userEvent.click(screen.getByRole('tab', { name: 'Più veloci' }));
  const rows = await screen.findAllByRole('listitem');
  expect(within(rows[0]).getByText('28,00')).toBeInTheDocument();
  expect(within(rows[1]).getByText('—')).toBeInTheDocument();
});

test('archive shows statuses', async () => {
  m.feed.mockResolvedValue([
    feedRow({ id: '1', status: 'skipped', p2_nickname: null, p2_id: null }),
    feedRow({ id: '2', status: 'confirmed', week_start: '2026-11-23' }),
    feedRow({ id: '3', status: 'completed', week_start: '2026-11-16', p1_time_cs: 3000, p2_time_cs: 3100 }),
    feedRow({ id: '4', status: 'pending', week_start: '2026-12-07' }),
  ]);
  render(<Archive />);
  expect(await screen.findByText('Saltata')).toBeInTheDocument();
  expect(screen.getByText('Da disputare')).toBeInTheDocument();
  expect(screen.getByText('In attesa di conferma')).toBeInTheDocument();
  expect(screen.getByText('30,00 – 31,00')).toBeInTheDocument();
  expect(screen.getByText('Settimana del 16 nov')).toBeInTheDocument();
});

test('team shows members and edit for me', async () => {
  m.listPlayers.mockResolvedValue([
    { id: 'a', nickname: 'Alfa', photo_path: 'x', level: 1 },
    { id: 'b', nickname: 'Beta', photo_path: 'y', level: 1 },
  ]);
  render(<Team me="a" />);
  expect(await screen.findByText('Beta')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Modifica il mio profilo' }));
  expect(screen.getByLabelText('Nickname')).toHaveValue('Alfa');
});

test('admin with wrong code', async () => {
  m.adminCheck.mockResolvedValue(false);
  render(<Admin onClose={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Codice admin'), 'NO');
  await userEvent.click(screen.getByRole('button', { name: 'Entra' }));
  expect(await screen.findByText('Codice admin non valido')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Estrai adesso' })).not.toBeInTheDocument();
});

test('admin actions', async () => {
  m.adminCheck.mockResolvedValue(true);
  m.listPlayers.mockResolvedValue([{ id: 'b', nickname: 'Beta', photo_path: 'y', level: 1 }]);
  render(<Admin onClose={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Codice admin'), 'ADMIN');
  await userEvent.click(screen.getByRole('button', { name: 'Entra' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Estrai adesso' }));
  expect(m.adminDrawNow).toHaveBeenCalledWith('ADMIN');
  await userEvent.click(screen.getByRole('button', { name: 'Togli Beta' }));
  await userEvent.click(screen.getByRole('button', { name: 'Sì, togli Beta' }));
  expect(m.adminRemovePlayer).toHaveBeenCalledWith('ADMIN', 'b');
  await userEvent.type(screen.getByLabelText('Nuovo codice squadra'), 'SQUALI');
  await userEvent.click(screen.getByRole('button', { name: 'Cambia codice' }));
  expect(m.adminSetTeamCode).toHaveBeenCalledWith('ADMIN', 'SQUALI');
});

test('team enables notifications', async () => {
  m.listPlayers.mockResolvedValue([{ id: 'a', nickname: 'Alfa', photo_path: 'x', level: 1 }]);
  render(<Team me="a" />);
  await userEvent.click(await screen.findByRole('button', { name: /Avvisami/ }));
  expect(await screen.findByText('Notifiche attive ✓')).toBeInTheDocument();
});

test('archive lets you enter times for a past confirmed challenge', async () => {
  m.feed.mockResolvedValue([
    feedRow({ id: 'new', status: 'pending', week_start: '2026-12-07' }),
    feedRow({ id: 'old', status: 'confirmed', week_start: '2026-11-30', p1_response: 'accepted', p2_response: 'accepted' }),
  ]);
  render(<Archive />);
  await userEvent.click(await screen.findByRole('button', { name: 'Inserisci tempi' }));
  await userEvent.type(screen.getByLabelText('Tempo di Squalo'), '31,45');
  await userEvent.type(screen.getByLabelText('Tempo di Tritone'), '32,10');
  await userEvent.click(screen.getByRole('button', { name: 'Salva tempi' }));
  expect(m.submitTimes).toHaveBeenCalledWith('old', 3145, 3210);
});

test('archive lets you correct an old completed challenge', async () => {
  m.feed.mockResolvedValue([feedRow({ id: 'old', status: 'completed', p1_time_cs: 3000, p2_time_cs: 3100 })]);
  render(<Archive />);
  expect(await screen.findByRole('button', { name: 'Correggi' })).toBeInTheDocument();
});
