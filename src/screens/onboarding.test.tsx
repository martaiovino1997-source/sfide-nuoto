import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { api } from '../lib/api';
import App from '../App';
import ProfileSetup from './ProfileSetup';
import InstallHelp from './InstallHelp';
import Avatar from '../components/Avatar';

vi.mock('../lib/api', () => ({
  api: {
    ensureSession: vi.fn(),
    isMember: vi.fn(),
    myPlayerId: vi.fn(),
    joinTeam: vi.fn(),
    listPlayers: vi.fn(),
    createPlayer: vi.fn(),
    claimPlayer: vi.fn(),
    photoUrl: vi.fn(async (p: string) => `https://img/${p}`),
    feed: vi.fn(async () => []),
  },
}));

const m = vi.mocked(api);
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('installHelpSeen', '1');
  m.ensureSession.mockResolvedValue();
  m.listPlayers.mockResolvedValue([{ id: 'p1', nickname: 'Squalo', photo_path: 'a.jpg', level: 1 }]);
  URL.createObjectURL = vi.fn(() => 'blob:preview');
});

test('wrong team code shows error', async () => {
  m.isMember.mockResolvedValue(false);
  m.joinTeam.mockResolvedValue(false);
  render(<App />);
  await userEvent.type(await screen.findByLabelText('Codice squadra'), 'SBAGLIATO');
  await userEvent.click(screen.getByRole('button', { name: 'Entra' }));
  expect(await screen.findByText('Codice non valido')).toBeInTheDocument();
});

test('right team code leads to profile creation', async () => {
  m.isMember.mockResolvedValueOnce(false).mockResolvedValue(true);
  m.myPlayerId.mockResolvedValue(null);
  m.joinTeam.mockResolvedValue(true);
  render(<App />);
  await userEvent.type(await screen.findByLabelText('Codice squadra'), 'DELFINI');
  await userEvent.click(screen.getByRole('button', { name: 'Entra' }));
  expect(await screen.findByText('Crea il tuo profilo')).toBeInTheDocument();
});

test('join button needs an icon, a nickname and a level', async () => {
  render(<ProfileSetup onDone={vi.fn()} />);
  const btn = screen.getByRole('button', { name: 'Entra in squadra' });
  await userEvent.type(screen.getByLabelText('Nickname'), 'Squalo');
  expect(btn).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: 'Delfino' }));
  expect(btn).toBeDisabled(); // level still missing
  await userEvent.click(screen.getByRole('radio', { name: '🚄 Intercity' }));
  expect(btn).toBeEnabled();
});

test('duplicate nickname error is shown', async () => {
  m.createPlayer.mockRejectedValue(new Error('Nickname già usato'));
  const onDone = vi.fn();
  render(<ProfileSetup onDone={onDone} />);
  await userEvent.type(screen.getByLabelText('Nickname'), 'Squalo');
  await userEvent.click(screen.getByRole('radio', { name: 'Delfino' }));
  await userEvent.click(screen.getByRole('radio', { name: '🚆 Regionale' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Entra in squadra' }));
  expect(await screen.findByText('Nickname già usato')).toBeInTheDocument();
  expect(onDone).not.toHaveBeenCalled();
});

test('claim an existing profile', async () => {
  const onDone = vi.fn();
  m.claimPlayer.mockResolvedValue();
  render(<ProfileSetup onDone={onDone} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sono già in squadra' }));
  await userEvent.click(await screen.findByRole('button', { name: /Squalo/ }));
  expect(m.claimPlayer).toHaveBeenCalledWith('p1');
  expect(onDone).toHaveBeenCalled();
});

test('install help texts', () => {
  const { unmount } = render(<InstallHelp platform="ios" onClose={vi.fn()} />);
  expect(screen.getByText(/Condividi/)).toBeInTheDocument();
  expect(screen.getByText(/Aggiungi a Home/)).toBeInTheDocument();
  unmount();
  render(<InstallHelp platform="android" onClose={vi.fn()} />);
  expect(screen.getByText(/Installa app/)).toBeInTheDocument();
});

test('profile creation sends the chosen level and shows the privacy note', async () => {
  m.createPlayer.mockResolvedValue('p9');
  const onDone = vi.fn();
  render(<ProfileSetup onDone={onDone} />);
  expect(screen.getByText(/Usa un soprannome, non il tuo nome e cognome/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Nickname'), 'Squalo');
  await userEvent.click(screen.getByRole('radio', { name: 'Delfino' }));
  await userEvent.click(screen.getByRole('radio', { name: '🚄 Intercity' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Entra in squadra' }));
  expect(m.createPlayer).toHaveBeenCalledWith('Squalo', 'icon:delfino', 2);
  expect(onDone).toHaveBeenCalled();
});

test('an icon avatar shows the emoji and never asks for a photo url', () => {
  render(<Avatar path="icon:squalo" name="Squalo" />);
  expect(screen.getByLabelText('Squalo')).toHaveTextContent('🦈');
  expect(m.photoUrl).not.toHaveBeenCalled();
});
