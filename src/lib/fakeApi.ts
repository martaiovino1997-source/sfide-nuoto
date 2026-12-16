// Dati finti in memoria per provare l'interfaccia senza Supabase (VITE_FAKE_API=1).
import type { Api, BetRow, FeedRow, Player } from './types';
import { ICONS } from './icons';

const COLORS = ['#ef5350', '#ab47bc', '#5c6bc0', '#26a69a', '#ffa726', '#8d6e63', '#29b6f6'];
const svg = (name: string, i: number) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${COLORS[i % COLORS.length]}"/><text x="100" y="128" font-size="90" text-anchor="middle" fill="white" font-family="sans-serif" font-weight="bold">${name[0]}</text></svg>`,
  );

const players: Player[] = ['Squalo', 'Tritone', 'Orca', 'Delfina', 'Murena', 'Razza', 'Medusa'].map((n, i) => ({
  id: `p${i}`,
  nickname: n,
  photo_path: `icon:${ICONS[(i * 5) % ICONS.length].id}`,
  level: [3, 1, 2, 0, 1, 2, 0][i],
}));
const lvl = (id: string) => players.find((p) => p.id === id)!.level;
const nick = (id: string) => players.find((p) => p.id === id)!.nickname;
let member = localStorage.getItem('fake.member') === '1';
let me: string | null = localStorage.getItem('fake.me');

function row(id: string, week: string, a: string, b: string, status: FeedRow['status'], ta: number | null, tb: number | null, daysAgo: number): FeedRow {
  const at = new Date(Date.now() - daysAgo * 86400000).toISOString();
  return {
    id, week_start: week, status, created_at: at, confirmed_at: null, completed_at: status === 'completed' ? at : null,
    entered_by_nickname: status === 'completed' ? 'Orca' : null,
    p1_slot_id: `${id}a`, p1_id: a, p1_nickname: nick(a), p1_photo: players.find((p) => p.id === a)!.photo_path, p1_response: status === 'pending' ? 'pending' : 'accepted', p1_time_cs: ta, p1_level: lvl(a),
    p2_slot_id: `${id}b`, p2_id: b, p2_nickname: nick(b), p2_photo: players.find((p) => p.id === b)!.photo_path, p2_response: status === 'pending' ? 'pending' : 'accepted', p2_time_cs: tb, p2_level: lvl(b),
  };
}
const feed: FeedRow[] = [
  row('c4', '2026-11-30', 'p0', 'p1', 'pending', null, null, 0),
  row('c3', '2026-11-23', 'p2', 'p3', 'completed', 3012, 3088, 8),
  row('c2', '2026-11-16', 'p4', 'p0', 'skipped', null, null, 15),
  row('c1', '2026-11-09', 'p0', 'p5', 'completed', 2950, 3105, 22),
];

const bets: BetRow[] = [
  { challenge_id: 'c4', bettor_id: 'p2', bettor_nickname: 'Orca', on_player_id: 'p0', amount: 30, status: 'open', payout: null, created_at: new Date().toISOString() },
  { challenge_id: 'c4', bettor_id: 'p3', bettor_nickname: 'Delfina', on_player_id: 'p1', amount: 15, status: 'open', payout: null, created_at: new Date().toISOString() },
];
let coins = 100;

const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 150));

export const fakeApi: Api = {
  ensureSession: () => delay(undefined),
  async joinTeam(code) {
    member = code.trim().toUpperCase() === 'DELFINI';
    if (member) localStorage.setItem('fake.member', '1');
    return delay(member);
  },
  isMember: () => delay(member),
  myPlayerId: () => delay(me),
  listPlayers: () => delay([...players]),
  async createPlayer(nickname, icon, level) {
    const id = `p${players.length}`;
    players.push({ id, nickname, photo_path: icon, level });
    me = id;
    localStorage.setItem('fake.me', id);
    return delay(id);
  },
  async claimPlayer(id) {
    me = id;
    localStorage.setItem('fake.me', id);
  },
  async updateProfile(nickname, icon, level) {
    const p = players.find((x) => x.id === me);
    if (p) Object.assign(p, { nickname }, icon && { photo_path: icon }, level !== undefined && { level });
  },
  feed: (limit) => delay(feed.slice(0, limit ?? feed.length)),
  async respond(id, accept) {
    const c = feed.find((f) => f.id === id)!;
    if (c.p1_id === me) c.p1_response = accept ? 'accepted' : 'declined';
    if (c.p2_id === me) c.p2_response = accept ? 'accepted' : 'declined';
    if (c.p1_response === 'accepted' && c.p2_response === 'accepted') c.status = 'confirmed';
  },
  async submitTimes(id, t1, t2) {
    const c = feed.find((f) => f.id === id)!;
    Object.assign(c, { p1_time_cs: t1, p2_time_cs: t2, status: 'completed', completed_at: new Date().toISOString(), entered_by_nickname: nick(me!) });
  },
  standingsPoints: () =>
    delay(
      players.map((p, i) => ({
        player_id: p.id, nickname: p.nickname, photo_path: p.photo_path, level: p.level,
        played: [2, 0, 1, 1, 0, 1, 0][i] ?? 0, wins: [1, 0, 1, 0, 0, 0, 0][i] ?? 0, draws: 0,
        losses: [1, 0, 0, 1, 0, 1, 0][i] ?? 0, points: [3, 0, 3, 0, 0, 0, 0][i] ?? 0,
        best_cs: [2950, null, 3012, 3088, null, 3105, null][i] ?? null, rank: [1, 4, 1, 4, 4, 4, 4][i] ?? 4,
      })).sort((a, b) => a.rank - b.rank),
    ),
  standingsFastest: () =>
    delay(
      [
        { player_id: 'p0', nickname: 'Squalo', photo_path: players[0].photo_path, level: 3, best_cs: 2950, rank: 1 },
        { player_id: 'p2', nickname: 'Orca', photo_path: 'p2', level: 2, best_cs: 3012, rank: 2 },
        { player_id: 'p3', nickname: 'Delfina', photo_path: 'p3', level: 0, best_cs: 3088, rank: 3 },
        { player_id: 'p5', nickname: 'Razza', photo_path: 'p5', level: 2, best_cs: 3105, rank: 4 },
        { player_id: 'p1', nickname: 'Tritone', photo_path: 'p1', level: 1, best_cs: null, rank: null },
      ],
    ),
  async photoUrl(path) {
    const i = Number(path.replace('p', ''));
    return svg(players[i]?.nickname ?? '?', i);
  },
  adminCheck: (code) => delay(code === 'ADMIN'),
  adminRemovePlayer: () => delay(undefined),
  adminSetTeamCode: () => delay(undefined),
  adminDrawNow: () => delay(undefined),
  async adminSetLevel(_code, id, level) {
    const p = players.find((x) => x.id === id);
    if (p) p.level = level;
  },
  savePushSubscription: () => delay(undefined),
  bets: (id) => delay(bets.filter((b) => b.challenge_id === id)),
  async placeBet(id, on, amount) {
    if (amount > coins) throw new Error('Non hai abbastanza bracciate');
    coins -= amount;
    bets.push({ challenge_id: id, bettor_id: me!, bettor_nickname: nick(me!), on_player_id: on, amount, status: 'open', payout: null, created_at: new Date().toISOString() });
  },
  myCoins: () => delay(coins),
  standingsCoins: () =>
    delay(
      players
        .map((p, i) => ({ player_id: p.id, nickname: p.nickname, photo_path: p.photo_path, level: p.level, coins: [140, 115, 70, 95, 110, 100, 85][i] ?? 100, rank: 0 }))
        .sort((a, b) => b.coins - a.coins)
        .map((r, i) => ({ ...r, rank: i + 1 })),
    ),
};
