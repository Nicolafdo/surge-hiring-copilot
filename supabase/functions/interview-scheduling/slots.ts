export type Interval = { start: number; end: number };

export const overlaps = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;

const LK_OFFSET_MIN = 330; // Sri Lanka is UTC+05:30 all year
const lkDate = (ms: number) =>
  new Date(ms + LK_OFFSET_MIN * 60000).toISOString().slice(0, 10);
const hh = (h: number) => String(h).padStart(2, "0");

// Earliest free slots (Mon-Fri, working hours, Sri Lanka time) that avoid every busy interval.
export function suggestSlots(o: {
  busy: Interval[];
  minutes: number;
  fromMs: number;
  days: number;
  max?: number;
  dayStart?: number;
  dayEnd?: number;
  stepMin?: number;
}): Interval[] {
  const max = o.max ?? 12;
  const dayStart = o.dayStart ?? 9;
  const dayEnd = o.dayEnd ?? 17;
  const step = (o.stepMin ?? 30) * 60000;
  const len = o.minutes * 60000;
  const out: Interval[] = [];
  const day0 = Date.parse(`${lkDate(o.fromMs)}T00:00:00Z`);

  for (let d = 0; d <= o.days && out.length < max; d++) {
    const day = new Date(day0 + d * 86400000);
    const dow = day.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const date = day.toISOString().slice(0, 10);
    const open = Date.parse(`${date}T${hh(dayStart)}:00:00+05:30`);
    const close = Date.parse(`${date}T${hh(dayEnd)}:00:00+05:30`);
    for (let s = open; s + len <= close && out.length < max; s += step) {
      if (s < o.fromMs) continue;
      const slot = { start: s, end: s + len };
      if (o.busy.some((b) => overlaps(slot, b))) continue;
      out.push(slot);
    }
  }
  return out;
}
