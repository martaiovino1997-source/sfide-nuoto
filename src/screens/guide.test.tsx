import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import Shell from '../Shell';

vi.mock('./Home', () => ({ default: () => <h1>Schermata sfida</h1> }));
vi.mock('./Standings', () => ({ default: () => null }));
vi.mock('./Archive', () => ({ default: () => null }));
vi.mock('./Team', () => ({ default: () => null }));

beforeEach(() => localStorage.clear());

test('the guide opens by itself the first time, then the challenge', async () => {
  render(<Shell me="p1" />);
  expect(screen.getByRole('heading', { name: 'Come funziona' })).toBeInTheDocument();
  expect(screen.getByText(/48 ore/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Ho capito, iniziamo!' }));
  expect(screen.getByText('Schermata sfida')).toBeInTheDocument();
});

test('after the first time the app opens on the challenge and the guide stays in the Regole tab', async () => {
  localStorage.setItem('guideSeen', '1');
  render(<Shell me="p1" />);
  expect(screen.getByText('Schermata sfida')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Regole/ }));
  expect(screen.getByRole('heading', { name: 'Come funziona' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ho capito, iniziamo!' })).not.toBeInTheDocument();
});
