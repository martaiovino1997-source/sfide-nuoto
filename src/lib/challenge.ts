import type { FeedRow } from './types';

const WEEK = 7 * 86400000;

/** The challenge to feature on Home: open ones always, finished ones for a week. */
export function currentChallenge(feed: FeedRow[], now = Date.now()): FeedRow | null {
  const c = feed[0];
  if (!c) return null;
  if (c.status === 'pending' || c.status === 'confirmed') return c;
  const at = Date.parse(c.completed_at ?? c.created_at);
  return now - at < WEEK ? c : null;
}

export type Outcome = { kind: 'win'; winner: 1 | 2 } | { kind: 'draw' } | null;

export function outcome(c: FeedRow): Outcome {
  if (c.status !== 'completed' || c.p1_time_cs == null || c.p2_time_cs == null) return null;
  if (c.p1_time_cs === c.p2_time_cs) return { kind: 'draw' };
  return { kind: 'win', winner: c.p1_time_cs < c.p2_time_cs ? 1 : 2 };
}

const SEEN = 'seenSlots';
export function unseenSlots(c: FeedRow): string[] {
  const seen = new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? '[]'));
  return [c.p1_slot_id, c.p2_slot_id].filter((s): s is string => !!s && !seen.has(s));
}
export function markSeen(ids: string[]) {
  const seen: string[] = JSON.parse(localStorage.getItem(SEEN) ?? '[]');
  localStorage.setItem(SEEN, JSON.stringify([...new Set([...seen, ...ids])].slice(-50)));
}
