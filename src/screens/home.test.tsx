import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { api } from '../lib/api';
import Home from './Home';
import { feedRow } from '../test-fixtures';

vi.mock('../lib/api', () => ({
  api: {
    feed: vi.fn(),
    respond: vi.fn(async () => {}),
    submitTimes: vi.fn(async () => {}),
    photoUrl: vi.fn(async (p: string) => `https://img/${p}`),
  },
}));
const m = vi.mocked(api);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

test('reveal shows on first render and not after it was seen', async () => {
  m.feed.mockResolvedValue([feedRow()]);
  const { unmount } = render(<Home me="pX" />);
  expect(await screen.findByRole('dialog', { name: 'Estrazione' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Vai alla sfida' }));
  expect(screen.queryByRole('dialog', { name: 'Estrazione' })).not.toBeInTheDocument();
  unmount();
  render(<Home me="pX" />);
  expect(await screen.findByText('In attesa di conferma')).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: 'Estrazione' })).not.toBeInTheDocument();
});

test('reveal shows again for a substitute', async () => {
  localStorage.setItem('seenSlots', JSON.stringify(['s1', 's2']));
  m.feed.mockResolvedValue([feedRow({ p2_slot_id: 's3', p2_nickname: 'Orca' })]);
  render(<Home me="pX" />);
  expect(await screen.findByRole('dialog', { name: 'Estrazione' })).toBeInTheDocument();
});

function seen() {
  localStorage.setItem('seenSlots', JSON.stringify(['s1', 's2']));
}

test('invited player sees accept and decline', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow()]);
  render(<Home me="pA" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Accetto' }));
  expect(m.respond).toHaveBeenCalledWith('c1', true);
});

test('decline asks for confirmation', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow()]);
  render(<Home me="pB" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Rifiuto' }));
  expect(screen.getByText('Sicuro? Verrà estratto un sostituto')).toBeInTheDocument();
  expect(m.respond).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Sì, rifiuto' }));
  expect(m.respond).toHaveBeenCalledWith('c1', false);
});

test('not invited sees waiting state with who accepted', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow({ p1_response: 'accepted' })]);
  render(<Home me="pX" />);
  expect(await screen.findByText('In attesa di conferma')).toBeInTheDocument();
  expect(screen.getByText('✓ Accettato')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Accetto' })).not.toBeInTheDocument();
});

test('confirmed: entering times', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow({ status: 'confirmed', p1_response: 'accepted', p2_response: 'accepted' })]);
  render(<Home me="pX" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Inserisci tempi' }));
  await userEvent.type(screen.getByLabelText('Tempo di Squalo'), '31,45');
  await userEvent.type(screen.getByLabelText('Tempo di Tritone'), '32,10');
  await userEvent.click(screen.getByRole('button', { name: 'Salva tempi' }));
  expect(m.submitTimes).toHaveBeenCalledWith('c1', 3145, 3210);
});

test('invalid time is rejected', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow({ status: 'confirmed', p1_response: 'accepted', p2_response: 'accepted' })]);
  render(<Home me="pX" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Inserisci tempi' }));
  await userEvent.type(screen.getByLabelText('Tempo di Squalo'), 'abc');
  await userEvent.type(screen.getByLabelText('Tempo di Tritone'), '32,10');
  await userEvent.click(screen.getByRole('button', { name: 'Salva tempi' }));
  expect(screen.getByText('Tempo non valido')).toBeInTheDocument();
  expect(m.submitTimes).not.toHaveBeenCalled();
});

test('completed with equal times shows a draw', async () => {
  seen();
  m.feed.mockResolvedValue([
    feedRow({ status: 'completed', completed_at: new Date().toISOString(), p1_time_cs: 3100, p2_time_cs: 3100, entered_by_nickname: 'Orca' }),
  ]);
  render(<Home me="pX" />);
  expect(await screen.findByText('Pareggio!')).toBeInTheDocument();
  expect(screen.getByText('Tempi inseriti da Orca')).toBeInTheDocument();
  expect(screen.getAllByText('31,00')).toHaveLength(2);
});

test('completed shows the winner', async () => {
  seen();
  m.feed.mockResolvedValue([feedRow({ status: 'completed', completed_at: new Date().toISOString(), p1_time_cs: 3000, p2_time_cs: 3100 })]);
  render(<Home me="pX" />);
  expect(await screen.findByText('Vince Squalo!')).toBeInTheDocument();
});

test('no current challenge', async () => {
  m.feed.mockResolvedValue([]);
  render(<Home me="pX" />);
  expect(await screen.findByText(/la prossima estrazione arriverà a sorpresa/)).toBeInTheDocument();
});

test('old completed challenge is not current', async () => {
  const old = new Date(Date.now() - 8 * 86400000).toISOString();
  m.feed.mockResolvedValue([feedRow({ status: 'completed', completed_at: old, created_at: old, p1_time_cs: 3000, p2_time_cs: 3100 })]);
  render(<Home me="pX" />);
  expect(await screen.findByText(/la prossima estrazione arriverà a sorpresa/)).toBeInTheDocument();
});
