import type { FeedRow } from './lib/types';

export function feedRow(over: Partial<FeedRow> = {}): FeedRow {
  return {
    id: 'c1',
    week_start: '2026-11-30',
    status: 'pending',
    created_at: new Date().toISOString(),
    confirmed_at: null,
    completed_at: null,
    entered_by_nickname: null,
    p1_slot_id: 's1',
    p1_id: 'pA',
    p1_nickname: 'Squalo',
    p1_photo: 'a.jpg',
    p1_response: 'pending',
    p1_time_cs: null,
    p1_level: 1,
    p2_slot_id: 's2',
    p2_id: 'pB',
    p2_nickname: 'Tritone',
    p2_photo: 'b.jpg',
    p2_response: 'pending',
    p2_time_cs: null,
    p2_level: 1,
    ...over,
  };
}
