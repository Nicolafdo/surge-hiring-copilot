import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { overlaps, suggestSlots, type Interval } from "./slots.ts";

const ALLOWED_ORIGINS = [
  "https://nicolafdo.github.io",
  "http://localhost:3000",
];
function cors(origin: string | null) {
  const allow =
    origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" },
  });

const Minutes = z.union([
  z.literal(30),
  z.literal(45),
  z.literal(60),
  z.literal(90),
]);
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("suggest"),
    application_id: z.string().uuid(),
    interviewer_ids: z.array(z.string().uuid()).min(1).max(5),
    minutes: Minutes,
    days: z.number().int().min(1).max(14).default(14),
  }),
  z.object({
    action: z.literal("book"),
    application_id: z.string().uuid(),
    interviewer_ids: z.array(z.string().uuid()).min(1).max(5),
    minutes: Minutes,
    starts_at: z.string().datetime({ offset: true }),
    location: z.string().trim().min(3).max(300),
  }),
]);

// ---------------- Google Calendar (service account, free/busy only) ----------------
const b64url = (data: string | ArrayBuffer) => {
  const bin =
    typeof data === "string"
      ? data
      : String.fromCharCode(...new Uint8Array(data));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function fetchTimeout(url: string, init: RequestInit, ms = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

let cached: { token: string; exp: number } | null = null;
async function googleToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const raw = Deno.env.get("GOOGLE_SA_JSON_B64");
  if (!raw) throw new Error("Google credentials are not configured");
  const sa = JSON.parse(atob(raw)) as {
    client_email: string;
    private_key: string;
  };
  const pem = sa.private_key.replace(
    /-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,
    "",
  );
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/calendar.freebusy",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${head}.${claims}`),
  );
  const res = await fetchTimeout("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${head}.${claims}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
  const data = await res.json();
  cached = {
    token: data.access_token,
    exp: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cached.token;
}

// calendar id -> busy intervals, or null when that calendar could not be read (for example not shared)
async function googleBusy(
  calendarIds: string[],
  fromIso: string,
  toIso: string,
) {
  const token = await googleToken();
  const res = await fetchTimeout(
    "https://www.googleapis.com/calendar/v3/freeBusy",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin: fromIso,
        timeMax: toIso,
        timeZone: "Asia/Colombo",
        items: calendarIds.map((id) => ({ id })),
      }),
    },
  );
  if (!res.ok) throw new Error(`Google FreeBusy failed (${res.status})`);
  const data = await res.json();
  const out = new Map<string, Interval[] | null>();
  for (const id of calendarIds) {
    const c = data?.calendars?.[id];
    if (!c || (Array.isArray(c.errors) && c.errors.length)) out.set(id, null);
    else
      out.set(
        id,
        (c.busy ?? []).map((b: { start: string; end: string }) => ({
          start: Date.parse(b.start),
          end: Date.parse(b.end),
        })),
      );
  }
  return out;
}

// ---------------- our own bookings ----------------
// deno-lint-ignore no-explicit-any
async function internalBusy(
  admin: any,
  ids: string[],
  candidateId: string,
  fromIso: string,
  toIso: string,
) {
  const { data: ivs } = await admin
    .from("interviews")
    .select("id, application_id, starts_at, ends_at")
    .eq("status", "scheduled")
    .lt("starts_at", toIso)
    .gt("ends_at", fromIso);
  if (!ivs?.length) return [] as Interval[];
  const { data: panel } = await admin
    .from("interview_panel")
    .select("interview_id, interviewer_id")
    .in(
      "interview_id",
      ivs.map((i: { id: string }) => i.id),
    );
  const { data: candApps } = await admin
    .from("applications")
    .select("id")
    .eq("candidate_id", candidateId);
  const mine = new Set((candApps ?? []).map((a: { id: string }) => a.id));
  const wanted = new Set(ids);
  const withPanel = new Set(
    (panel ?? [])
      .filter((p: { interviewer_id: string }) => wanted.has(p.interviewer_id))
      .map((p: { interview_id: string }) => p.interview_id),
  );
  return ivs
    .filter(
      (i: { id: string; application_id: string }) =>
        withPanel.has(i.id) || mine.has(i.application_id),
    )
    .map((i: { starts_at: string; ends_at: string }) => ({
      start: Date.parse(i.starts_at),
      end: Date.parse(i.ends_at),
    }));
}

const KNOWN = [
  "already has an interview at that time",
  "already scheduled",
  "at least one hour from now",
  "different interviewers",
  "Only interviewer accounts",
  "Interview invited stage",
  "secure (https)",
  "duration of",
];

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST")
    return reply({ error: "Method not allowed" }, 405, origin);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Invalid request" }, 400, origin);
  const body = parsed.data;
  const ids = body.interviewer_ids;
  if (new Set(ids).size !== ids.length)
    return reply({ error: "Choose different interviewers." }, 400, origin);

  const pub = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  const sec = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? pub.default;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? sec.default;
  const url = Deno.env.get("SUPABASE_URL");
  if (!url || !anon || !service)
    return reply({ error: "Server is not configured." }, 500, origin);

  // only HR
  const userSb = createClient(url, anon, {
    global: {
      headers: { Authorization: req.headers.get("Authorization") ?? "" },
    },
  });
  const { data: role, error: roleErr } = await userSb.rpc("my_role");
  if (roleErr || role !== "hr")
    return reply({ error: "Only HR can schedule interviews." }, 403, origin);
  const { data: u } = await userSb.auth.getUser();
  const userId = u.user?.id;
  if (!userId) return reply({ error: "Not signed in." }, 401, origin);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: people } = await admin
    .from("profiles")
    .select("id, full_name, role, calendar_id")
    .in("id", ids);
  if (
    !people ||
    people.length !== ids.length ||
    people.some((p) => p.role !== "interviewer")
  )
    return reply(
      { error: "Only interviewer accounts can be added to a panel." },
      400,
      origin,
    );
  const { data: app } = await admin
    .from("applications")
    .select("id, candidate_id, status")
    .eq("id", body.application_id)
    .maybeSingle();
  if (!app) return reply({ error: "Application not found." }, 404, origin);
  if (app.status !== "interview_invited")
    return reply(
      { error: "The application must be at the Interview invited stage." },
      409,
      origin,
    );

  const step = 30 * 60000;
  const earliest = Math.ceil((Date.now() + 2 * 3600_000) / step) * step;
  const fromMs =
    body.action === "suggest" ? earliest : Date.parse(body.starts_at);
  const toMs =
    body.action === "suggest"
      ? earliest + (body.days + 1) * 86400000
      : fromMs + body.minutes * 60000;
  const fromIso = new Date(fromMs).toISOString();
  const toIso = new Date(toMs).toISOString();

  // Google availability
  const calendarIds = [
    ...new Set(
      people.filter((p) => p.calendar_id).map((p) => p.calendar_id as string),
    ),
  ];
  let gmap = new Map<string, Interval[] | null>();
  let googleDown = false;
  if (calendarIds.length) {
    try {
      gmap = await googleBusy(calendarIds, fromIso, toIso);
    } catch (e) {
      googleDown = true;
      console.error(
        "interview-scheduling: Google check failed:",
        e instanceof Error ? e.message.slice(0, 160) : "unknown",
      );
    }
  }
  const checked = people.map((p) => {
    const busy = p.calendar_id ? gmap.get(p.calendar_id) : undefined;
    return {
      id: p.id,
      name: (p.full_name ?? "").trim() || "Interviewer",
      source: Array.isArray(busy)
        ? ("google" as const)
        : ("unchecked" as const),
      busy: Array.isArray(busy) ? busy : [],
    };
  });
  const unchecked = checked
    .filter((c) => c.source === "unchecked")
    .map((c) => c.name);
  const internal = await internalBusy(
    admin,
    ids,
    app.candidate_id,
    fromIso,
    toIso,
  );
  const busy: Interval[] = [...internal, ...checked.flatMap((c) => c.busy)];

  if (body.action === "suggest") {
    const slots = suggestSlots({
      busy,
      minutes: body.minutes,
      fromMs: earliest,
      days: body.days,
    }).map((s) => ({
      start: new Date(s.start).toISOString(),
      end: new Date(s.end).toISOString(),
    }));
    return reply(
      {
        slots,
        checked: checked.map(({ id, name, source }) => ({ id, name, source })),
        all_checked: unchecked.length === 0,
        google_unreachable: googleDown,
      },
      200,
      origin,
    );
  }

  // book: Google must have checked everyone, and nobody may be busy
  if (unchecked.length)
    return reply(
      {
        error:
          `Availability could not be checked in Google Calendar for: ${unchecked.join(", ")}. ` +
          "Use the manual option instead.",
      },
      409,
      origin,
    );
  const slot: Interval = { start: fromMs, end: toMs };
  const clash = checked
    .filter((c) => c.busy.some((b) => overlaps(slot, b)))
    .map((c) => c.name);
  if (clash.length)
    return reply(
      {
        error: `${clash.join(", ")} is no longer free at that time. Please choose another slot.`,
      },
      409,
      origin,
    );

  const { data: id, error } = await admin.rpc("_schedule_core", {
    p_actor: userId,
    p_application_id: body.application_id,
    p_interviewer_ids: ids,
    p_starts: fromIso,
    p_minutes: body.minutes,
    p_location: body.location,
    p_source: "google",
  });
  if (error) {
    console.error(
      "interview-scheduling: booking refused:",
      error.message.slice(0, 120),
    );
    const known = KNOWN.some((k) => error.message.includes(k));
    return reply(
      { error: known ? error.message : "Could not schedule the interview." },
      409,
      origin,
    );
  }
  return reply({ ok: true, interview_id: id }, 200, origin);
});
