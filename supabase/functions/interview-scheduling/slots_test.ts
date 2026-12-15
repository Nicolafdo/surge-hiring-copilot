import { assertEquals } from "jsr:@std/assert@1";
import { suggestSlots } from "./slots.ts";

const T = (s: string) => Date.parse(s);

Deno.test("weekends are skipped", () => {
  const s = suggestSlots({
    busy: [],
    minutes: 60,
    fromMs: T("2026-12-12T00:00:00+05:30"),
    days: 5,
    max: 1,
  });
  assertEquals(
    new Date(s[0].start).toISOString(),
    new Date("2026-12-14T09:00:00+05:30").toISOString(),
  );
});

Deno.test("busy time is avoided", () => {
  const busy = [
    {
      start: T("2026-12-14T09:00:00+05:30"),
      end: T("2026-12-14T10:00:00+05:30"),
    },
  ];
  const s = suggestSlots({
    busy,
    minutes: 60,
    fromMs: T("2026-12-14T00:00:00+05:30"),
    days: 0,
    max: 1,
  });
  assertEquals(
    new Date(s[0].start).toISOString(),
    new Date("2026-12-14T10:00:00+05:30").toISOString(),
  );
});

Deno.test("the last slot ends by 17:00", () => {
  const s = suggestSlots({
    busy: [],
    minutes: 60,
    fromMs: T("2026-12-14T00:00:00+05:30"),
    days: 0,
    max: 50,
  });
  assertEquals(
    new Date(s[s.length - 1].start).toISOString(),
    new Date("2026-12-14T16:00:00+05:30").toISOString(),
  );
});

Deno.test("nothing is offered before the earliest allowed time", () => {
  const s = suggestSlots({
    busy: [],
    minutes: 30,
    fromMs: T("2026-12-14T11:10:00+05:30"),
    days: 0,
    max: 1,
  });
  assertEquals(
    new Date(s[0].start).toISOString(),
    new Date("2026-12-14T11:30:00+05:30").toISOString(),
  );
});

Deno.test("longer interviews leave fewer slots", () => {
  const a = suggestSlots({
    busy: [],
    minutes: 30,
    fromMs: T("2026-12-14T00:00:00+05:30"),
    days: 0,
    max: 99,
  }).length;
  const b = suggestSlots({
    busy: [],
    minutes: 90,
    fromMs: T("2026-12-14T00:00:00+05:30"),
    days: 0,
    max: 99,
  }).length;
  assertEquals(a > b, true);
});
