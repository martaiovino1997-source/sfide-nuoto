import { supabase } from './supabase';
import type { Api, BetRow, CoinsRow, FastestRow, FeedRow, Player, PointsRow } from './types';

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

async function select<T>(view: string, order?: { column: string; ascending: boolean }, limit?: number): Promise<T[]> {
  let q = supabase.from(view).select('*');
  if (order) q = q.order(order.column, { ascending: order.ascending, nullsFirst: false });
  if (limit) q = q.limit(limit);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T[];
}

async function uploadPhoto(photo: Blob): Promise<string> {
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, photo, { contentType: 'image/jpeg' });
  if (error) throw new Error('Caricamento della foto non riuscito');
  return path;
}

const urlCache = new Map<string, { url: string; until: number }>();

export const realApi: Api = {
  async ensureSession() {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw new Error(`Connessione non riuscita, riprova (${error.message})`);
    }
  },
  joinTeam: (code) => rpc<boolean>('join_team', { p_code: code }),
  isMember: () => rpc<boolean>('is_member'),
  myPlayerId: () => rpc<string | null>('my_player_id'),
  listPlayers: () => select<Player>('players', { column: 'nickname', ascending: true }),
  async createPlayer(nickname, photo, level) {
    const path = await uploadPhoto(photo);
    return rpc<string>('create_player', { p_nickname: nickname, p_photo_path: path, p_level: level });
  },
  claimPlayer: (id) => rpc('claim_player', { p_player_id: id }),
  async updateProfile(nickname, photo) {
    const path = photo ? await uploadPhoto(photo) : null;
    await rpc('update_profile', { p_nickname: nickname, p_photo_path: path });
  },
  feed: (limit) => select<FeedRow>('challenge_feed', { column: 'created_at', ascending: false }, limit),
  respond: (id, accept) => rpc('respond', { p_challenge_id: id, p_accept: accept }),
  submitTimes: (id, t1, t2) => rpc('submit_times', { p_challenge_id: id, p_time1_cs: t1, p_time2_cs: t2 }),
  standingsPoints: () => select<PointsRow>('standings_points', { column: 'rank', ascending: true }),
  standingsFastest: () => select<FastestRow>('standings_fastest'),
  async photoUrl(path) {
    const hit = urlCache.get(path);
    if (hit && hit.until > Date.now()) return hit.url;
    const { data, error } = await supabase.storage.from('photos').createSignedUrl(path, 3600);
    if (error || !data) throw new Error('Foto non disponibile');
    urlCache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
    return data.signedUrl;
  },
  adminCheck: (code) => rpc<boolean>('admin_check', { p_code: code }),
  adminRemovePlayer: (code, id) => rpc('admin_remove_player', { p_admin: code, p_player_id: id }),
  adminSetTeamCode: (code, next) => rpc('admin_set_team_code', { p_admin: code, p_new: next }),
  adminDrawNow: (code) => rpc('admin_draw_now', { p_admin: code }),
  adminSetLevel: (code, id, level) => rpc('admin_set_level', { p_admin: code, p_player_id: id, p_level: level }),
  async bets(challengeId) {
    const { data, error } = await supabase.from('bet_board').select('*').eq('challenge_id', challengeId).order('created_at');
    if (error) throw new Error(error.message);
    return data as BetRow[];
  },
  placeBet: (id, on, amount) => rpc('place_bet', { p_challenge_id: id, p_on_player: on, p_amount: amount }),
  myCoins: () => rpc<number>('my_coins'),
  standingsCoins: () => select<CoinsRow>('standings_coins', { column: 'rank', ascending: true }),
  async savePushSubscription(sub) {
    await rpc('save_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: sub.keys?.p256dh,
      p_auth: sub.keys?.auth,
    });
  },
};
