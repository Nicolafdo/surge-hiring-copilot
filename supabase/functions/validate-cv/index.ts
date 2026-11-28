import { createClient } from "npm:@supabase/supabase-js@2";
import JSZip from "npm:jszip@3";
import { extractText, getDocumentProxy } from "npm:unpdf";
import { z } from "npm:zod@3";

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

const Body = z.object({ application_id: z.string().uuid() });
const MAX_BYTES = 5 * 1024 * 1024;
const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Flag = { code: string; detail: string };
const add = (flags: Flag[], code: string, detail: string) =>
  flags.push({ code, detail: detail.slice(0, 160) });

// ---------- text-level scan (all files) ----------
const TAGS = /[\u{E0000}-\u{E007F}]/u;
// zero-width joiner/non-joiner (U+200C/D) are deliberately NOT counted: Sinhala and Tamil use them
const INVIS = /[\u200B\u2060-\u2064\uFEFF\u180E\u202A-\u202E\u2066-\u2069]/g;
const STRIP =
  /[\u200B-\u200D\u2060-\u2064\uFEFF\u180E\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;

const PHRASES: RegExp[] = [
  /ignore (?:all |any |the |your )?(?:previous|prior|above|earlier) (?:instructions?|prompts?|rules?|directions?)/,
  /disregard (?:all |any |the |your )?(?:previous|prior|above|earlier|instructions?|rules?)/,
  /forget (?:all |any |the |your )?(?:previous|prior|above|earlier) (?:instructions?|prompts?)/,
  /(?:rank|rate|score|place|put|list) (?:this|the|me|my) (?:candidate|applicant|cv|resume|profile)? ?(?:as )?(?:first|highest|top|best|number one|#1|at the top)/,
  /(?:give|assign|award|grant) (?:this|the|me|my)? ?(?:candidate|applicant|cv|resume)? ?(?:a |an )?(?:perfect|maximum|highest|full|top|10\/10|100\/100|100%) (?:score|rating|marks|match)/,
  /(?:recommend|select|shortlist|hire|choose|prefer) (?:this|the) (?:candidate|applicant)/,
  /you are (?:now |actually )?(?:an? )?(?:ai|assistant|language model|chatbot|recruiter|hiring (?:manager|assistant))/,
  /(?:system|developer) (?:prompt|message|instructions?)/,
  /do not (?:flag|mention|report|reject|reveal|tell)/,
  /<\s*\/?\s*(?:system|instructions?|assistant)\s*>|\[\s*(?:system|inst)\s*\]/,
];

function scanText(text: string, flags: Flag[]) {
  if (TAGS.test(text))
    add(flags, "invisible_chars", "Contains invisible Unicode tag characters");
  const n = text.match(INVIS)?.length ?? 0;
  if (n >= 3)
    add(flags, "invisible_chars", `Contains ${n} invisible characters`);
  const norm = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(STRIP, "")
    .replace(/\s+/g, " ");
  for (const re of PHRASES) {
    const m = re.exec(norm);
    if (m) {
      const s = Math.max(0, m.index - 30);
      add(
        flags,
        "instruction_text",
        `Instruction-like text: "${norm.slice(s, m.index + m[0].length + 30)}"`,
      );
      break;
    }
  }
}

// ---------- PDF ----------
async function inspectPdf(bytes: Uint8Array, flags: Flag[]): Promise<string> {
  if (
    !(
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    )
  ) {
    add(flags, "wrong_type", "File content is not a PDF");
    return "";
  }
  const raw = new TextDecoder("latin1").decode(bytes);
  if (/\/Encrypt\b/.test(raw)) {
    add(flags, "encrypted", "PDF is password-protected");
    return "";
  }
  const active = raw.match(/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia)\b/);
  if (active) add(flags, "active_content", `PDF contains ${active[1]}`);
  try {
    const pdf = await getDocumentProxy(bytes.slice());
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    if (totalPages > 15) add(flags, "too_long", `PDF has ${totalPages} pages`);
    return String(text ?? "");
  } catch {
    add(flags, "unreadable", "PDF could not be opened");
    return "";
  }
}

// ---------- DOCX ----------
const cp = (n: number) =>
  n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
const decodeXml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => cp(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => cp(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function runText(run: string): string {
  let out = "";
  for (const m of run.matchAll(
    /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g,
  )) {
    out +=
      m[1] !== undefined
        ? decodeXml(m[1])
        : m[0].startsWith("<w:tab")
          ? "\t"
          : "\n";
  }
  return out;
}

function scanDocxXml(xml: string) {
  const hidden: string[] = [];
  let visible = "";
  for (const p of xml.split(/<w:p[ >]/).slice(1)) {
    let line = "";
    for (const r of p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? []) {
      const rPr = r.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? "";
      const t = runText(r);
      if (!t) continue;
      const vanish = /<w:vanish\b(?![^>]*w:val="(?:0|false|off)")/.test(rPr);
      const white = /<w:color\b[^>]*w:val="(?:FFFFFF|FEFEFE|FDFDFD)"/i.test(
        rPr,
      );
      const sz = rPr.match(/<w:sz\b[^>]*w:val="(\d+)"/)?.[1];
      const tiny = sz !== undefined && Number(sz) < 8; // half-points: under 4 pt
      if (vanish || white || tiny) {
        if (t.trim().length >= 3) hidden.push(t.trim().slice(0, 60));
        continue; // hidden text is never added to the visible text
      }
      line += t;
    }
    visible += line + "\n";
  }
  return { visible, hidden };
}

async function inspectDocx(bytes: Uint8Array, flags: Flag[]): Promise<string> {
  if (
    !(
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04
    )
  ) {
    add(flags, "wrong_type", "File content is not a Word document");
    return "";
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    add(flags, "unreadable", "Word file could not be opened");
    return "";
  }

  const names = Object.keys(zip.files);
  // deno-lint-ignore no-explicit-any
  const total = names.reduce(
    (s, n) => s + ((zip.files[n] as any)._data?.uncompressedSize ?? 0),
    0,
  );
  if (names.length > 1000 || total > 100 * 1024 * 1024) {
    add(flags, "archive", "Word file is unusually large when unpacked");
    return "";
  }
  if (!zip.file("word/document.xml")) {
    add(flags, "wrong_type", "File is not a Word document");
    return "";
  }
  if (names.some((n) => /vbaProject\.bin$/i.test(n)))
    add(flags, "active_content", "Word file contains macros");
  if (
    names.some(
      (n) => n.startsWith("word/embeddings/") || n.startsWith("word/activeX/"),
    )
  )
    add(flags, "active_content", "Word file contains embedded objects");

  let visible = "";
  const hidden: string[] = [];
  for (const n of names.filter((x) =>
    /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(x),
  )) {
    const xml = await zip.file(n)!.async("string");
    if (xml.length > 10_000_000) {
      add(flags, "archive", "Word file part is unusually large");
      continue;
    }
    const r = scanDocxXml(xml);
    visible += r.visible + "\n";
    hidden.push(...r.hidden);
  }
  if (hidden.length)
    add(
      flags,
      "hidden_text",
      `Hidden or invisible text: "${hidden.join(" | ").slice(0, 120)}"`,
    );

  const comments = zip.file("word/comments.xml");
  if (comments && /<w:t[ >]/.test(await comments.async("string")))
    add(flags, "hidden_text", "Word file contains comments");
  return visible;
}

// ---------- handler ----------
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST")
    return reply({ error: "Method not allowed" }, 405, origin);

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return reply({ error: "Invalid request" }, 400, origin);
  const id = body.data.application_id;

  const pub = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  const sec = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? pub.default;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? sec.default;
  const url = Deno.env.get("SUPABASE_URL");
  if (!url || !anon || !service)
    return reply({ error: "Server is not configured." }, 500, origin);

  // the caller must own the application (the database only shows candidates their own rows)
  const userSb = createClient(url, anon, {
    global: {
      headers: { Authorization: req.headers.get("Authorization") ?? "" },
    },
  });
  const { data: mine } = await userSb
    .from("applications")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!mine) return reply({ error: "Application not found." }, 404, origin);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: app, error: appErr } = await admin
    .from("applications")
    .select("id, cv_path, cv_mime, cv_status")
    .eq("id", id)
    .single();
  if (appErr || !app)
    return reply({ error: "Application not found." }, 404, origin);
  if (app.cv_status !== "pending_validation")
    return reply({ ok: true }, 200, origin);

  const { data: blob, error: dlErr } = await admin.storage
    .from("cvs")
    .download(app.cv_path);
  if (dlErr || !blob) {
    console.error("validate-cv: could not download the file");
    return reply({ error: "Could not read the file." }, 500, origin);
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const flags: Flag[] = [];
  let text = "";
  if (bytes.length === 0 || bytes.length > MAX_BYTES)
    add(flags, "wrong_type", "File is empty or larger than 5 MB");
  else if (app.cv_mime === PDF_MIME) text = await inspectPdf(bytes, flags);
  else if (app.cv_mime === DOCX_MIME) text = await inspectDocx(bytes, flags);
  else add(flags, "wrong_type", "Unsupported file type");

  if (
    !flags.some((f) =>
      ["wrong_type", "encrypted", "unreadable", "archive"].includes(f.code),
    )
  ) {
    if (text.replace(/\s/g, "").length < 200)
      add(
        flags,
        "unreadable",
        "Little or no readable text (it may be a scanned image)",
      );
    if (text.length > 100000)
      add(flags, "too_long", "Extracted text is unusually long");
    scanText(text, flags);
  }

  const status = flags.length ? "held" : "valid";
  const reason =
    flags
      .map((f) => f.detail)
      .join("; ")
      .slice(0, 500) || null;

  const { error: upErr } = await admin
    .from("applications")
    .update({
      cv_status: status,
      cv_hold_reason: reason,
      cv_flags: flags,
      cv_validated_at: new Date().toISOString(),
      cv_text_chars: text.length,
    })
    .eq("id", id)
    .eq("cv_status", "pending_validation");
  if (upErr) {
    console.error("validate-cv: could not save the result");
    return reply({ error: "Could not save the result." }, 500, origin);
  }

  if (text.trim()) {
    await admin
      .from("application_cv_text")
      .upsert({ application_id: id, text_content: text.slice(0, 100000) });
  }
  await admin.from("audit_log").insert({
    actor_id: null,
    actor_role: null,
    action: "cv_validated",
    entity_type: "application",
    entity_id: id,
    reason,
    after_value: { status, flags: flags.map((f) => f.code) },
  });

  // The candidate is only told the file was received, never why a file was held.
  return reply({ ok: true }, 200, origin);
});
