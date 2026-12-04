const RE = /^(?:(\d{1,2}):)?(\d{1,2})(?:[.,](\d{1,2}))?$/;

/** Parses a swim time ("31,45", "1:02.30", "31") into hundredths of a second; null if invalid. */
export function parseTime(input: string): number | null {
  const m = RE.exec(input.trim());
  if (!m) return null;
  const min = m[1] ? Number(m[1]) : 0;
  const sec = Number(m[2]);
  const frac = m[3] ? Number(m[3].padEnd(2, '0')) : 0;
  if (m[1] && sec >= 60) return null;
  const cs = min * 6000 + sec * 100 + frac;
  return cs >= 1 && cs <= 59999 ? cs : null;
}

/** Formats hundredths of a second as "31,45" or "1:02,30". */
export function formatTime(cs: number): string {
  const min = Math.floor(cs / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  const frac = String(cs % 100).padStart(2, '0');
  return min > 0 ? `${min}:${String(sec).padStart(2, '0')},${frac}` : `${sec},${frac}`;
}
