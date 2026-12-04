import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { api, type BetRow } from '../lib/api';
import BetPanel from '../components/BetPanel';
import Standings from './Standings';
import { feedRow } from '../test-fixtures';

vi.mock('../lib/api', () => ({
  api: {
    bets: vi.fn(),
    placeBet: vi.fn(async () => {}),
    myCoins: vi.fn(async () => 100),
    standingsPoints: vi.fn(async () => []),
    standingsFastest: vi.fn(async () => []),
    standingsCoins: vi.fn(),
    photoUrl: vi.fn(async (p: string) => `https://img/${p}`),
  },
}));
const m = vi.mocked(api);

const b = (over: Partial<BetRow>): BetRow => ({
  challenge_id: 'c1', bettor_id: 'pX', bettor_nickname: 'Orca', on_player_id: 'pA', amount: 20,
  status: 'open', payout: null, created_at: '2026-12-01T10:00:00Z', ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.bets.mockResolvedValue([]);
  m.myCoins.mockResolvedValue(100);
});

test('challengers cannot bet', async () => {
  render(<BetPanel c={feedRow()} me="pA" />);
  expect(await screen.findByText('Gli sfidanti non puntano')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Punta' })).not.toBeInTheDocument();
});

test('another teammate places a bet', async () => {
  m.bets.mockResolvedValueOnce([]).mockResolvedValue([b({ bettor_id: 'pX', amount: 20 })]);
  render(<BetPanel c={feedRow()} me="pX" />);
  expect(await screen.findByText('Hai 🪙 100 bracciate')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: 'Squalo' }));
  await userEvent.clear(screen.getByLabelText('Bracciate'));
  await userEvent.type(screen.getByLabelText('Bracciate'), '20');
  await userEvent.click(screen.getByRole('button', { name: 'Punta' }));
  expect(m.placeBet).toHaveBeenCalledWith('c1', 'pA', 20);
  expect(await screen.findByText('Orca 🪙 20 su Squalo')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Punta' })).not.toBeInTheDocument();
});

test('server errors are shown', async () => {
  m.placeBet.mockRejectedValueOnce(new Error('Non hai abbastanza bracciate'));
  render(<BetPanel c={feedRow()} me="pX" />);
  await userEvent.click(await screen.findByRole('radio', { name: 'Tritone' }));
  await userEvent.type(screen.getByLabelText('Bracciate'), '500');
  await userEvent.click(screen.getByRole('button', { name: 'Punta' }));
  expect(await screen.findByText('Non hai abbastanza bracciate')).toBeInTheDocument();
});

test('totals per challenger, refunded bets excluded', async () => {
  m.bets.mockResolvedValue([
    b({ bettor_id: '1', amount: 30, on_player_id: 'pA' }),
    b({ bettor_id: '2', amount: 10, on_player_id: 'pA' }),
    b({ bettor_id: '3', amount: 20, on_player_id: 'pB' }),
    b({ bettor_id: '4', amount: 50, on_player_id: 'pB', status: 'refunded' }),
  ]);
  render(<BetPanel c={feedRow()} me="pA" />);
  expect(await screen.findByText('🪙 40 su Squalo')).toBeInTheDocument();
  expect(screen.getByText('🪙 20 su Tritone')).toBeInTheDocument();
});

test('completed challenge shows winnings and closes bets', async () => {
  m.bets.mockResolvedValue([
    b({ bettor_nickname: 'Orca', amount: 10, status: 'won', payout: 25 }),
    b({ bettor_id: 'pY', bettor_nickname: 'Medusa', on_player_id: 'pB', amount: 15, status: 'lost', payout: 0 }),
  ]);
  render(<BetPanel c={feedRow({ status: 'completed', p1_time_cs: 3000, p2_time_cs: 3100 })} me="pZ" />);
  expect(await screen.findByText('+15')).toBeInTheDocument();
  expect(screen.getByText('perso')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Punta' })).not.toBeInTheDocument();
});

test('coins standings tab', async () => {
  m.standingsCoins.mockResolvedValue([
    { player_id: 'a', nickname: 'Orca', photo_path: 'x', level: 1, coins: 140, rank: 1 },
    { player_id: 'b', nickname: 'Medusa', photo_path: 'x', level: 2, coins: 70, rank: 2 },
  ]);
  render(<Standings me="a" />);
  await userEvent.click(screen.getByRole('tab', { name: 'Re delle scommesse' }));
  const rows = await screen.findAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('Orca');
  expect(rows[0]).toHaveTextContent('🪙 140');
  expect(rows[1]).toHaveTextContent('🪙 70');
});
