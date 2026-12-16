export type ChallengeStatus = 'pending' | 'confirmed' | 'completed' | 'skipped';
export type SlotResponse = 'pending' | 'accepted' | 'declined' | 'expired' | 'removed';

export interface Player {
  id: string;
  nickname: string;
  photo_path: string;
  level: number;
}

export interface FeedRow {
  id: string;
  week_start: string; // YYYY-MM-DD
  status: ChallengeStatus;
  created_at: string;
  confirmed_at: string | null;
  completed_at: string | null;
  entered_by_nickname: string | null;
  p1_slot_id: string | null;
  p1_id: string | null;
  p1_nickname: string | null;
  p1_photo: string | null;
  p1_response: SlotResponse | null;
  p1_time_cs: number | null;
  p1_level: number | null;
  p2_slot_id: string | null;
  p2_id: string | null;
  p2_nickname: string | null;
  p2_photo: string | null;
  p2_response: SlotResponse | null;
  p2_time_cs: number | null;
  p2_level: number | null;
}

export interface PointsRow {
  player_id: string;
  nickname: string;
  photo_path: string;
  level: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  best_cs: number | null;
  rank: number;
}

export interface FastestRow {
  player_id: string;
  nickname: string;
  photo_path: string;
  level: number;
  best_cs: number | null;
  rank: number | null;
}

export interface BetRow {
  challenge_id: string;
  bettor_id: string;
  bettor_nickname: string;
  on_player_id: string;
  amount: number;
  status: 'open' | 'won' | 'lost' | 'void' | 'refunded';
  payout: number | null;
  created_at: string;
}

export interface CoinsRow {
  player_id: string;
  nickname: string;
  photo_path: string;
  level: number;
  coins: number;
  rank: number;
}

export interface Api {
  ensureSession(): Promise<void>;
  joinTeam(code: string): Promise<boolean>;
  isMember(): Promise<boolean>;
  myPlayerId(): Promise<string | null>;
  listPlayers(): Promise<Player[]>;
  createPlayer(nickname: string, icon: string, level: number): Promise<string>;
  claimPlayer(id: string): Promise<void>;
  updateProfile(nickname: string, icon?: string, level?: number): Promise<void>;
  feed(limit?: number): Promise<FeedRow[]>;
  respond(challengeId: string, accept: boolean): Promise<void>;
  submitTimes(challengeId: string, time1: number, time2: number): Promise<void>;
  standingsPoints(): Promise<PointsRow[]>;
  standingsFastest(): Promise<FastestRow[]>;
  photoUrl(path: string): Promise<string>;
  adminCheck(code: string): Promise<boolean>;
  adminRemovePlayer(code: string, playerId: string): Promise<void>;
  adminSetTeamCode(code: string, newCode: string): Promise<void>;
  adminDrawNow(code: string): Promise<void>;
  adminSetLevel(code: string, playerId: string, level: number): Promise<void>;
  savePushSubscription(sub: PushSubscriptionJSON): Promise<void>;
  bets(challengeId: string): Promise<BetRow[]>;
  placeBet(challengeId: string, onPlayerId: string, amount: number): Promise<void>;
  myCoins(): Promise<number>;
  standingsCoins(): Promise<CoinsRow[]>;
}
