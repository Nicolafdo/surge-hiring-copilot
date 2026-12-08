"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { BASIS, CV_CHECK, OUTCOME, STAGE, VERDICT } from "@/lib/labels";
import InterviewScheduler from "@/lib/components/InterviewScheduler";

type App = {
  application_id: string;
  vacancy_id: string;
  vacancy_title: string;
  status: string;
  applied_at: string;
  full_name: string;
  email: string;
  phone: string;
  cv_path: string;
  cv_filename: string;
  cv_size_bytes: number;
  cv_status: string;
  cv_hold_reason: string | null;
  ai_consent: boolean | null;
  consent_notice_version: string | null;
  consented_at: string | null;
};
type Hist = {
  changed_at: string;
  from_stage: string | null;
  to_stage: string;
  changed_role: string;
  changed_by_name: string | null;
  reason: string | null;
};
type Move = { to_stage: string; reason_required: boolean };
type Profile = {
  summary: string;
  total_experience_years: number | null;
  skills: string[];
  experience: {
    title: string;
    employer: string;
    years: number | null;
    highlights: string[];
  }[];
  education: { level: string; field: string }[];
  certifications: string[];
  languages: string[];
};
type Ai = {
  status: string;
  profile: Profile | null;
  blinded_text: string | null;
  redactions: Record<string, number> | null;
  failure_reason: string | null;
  provider: string | null;
  model: string | null;
  parsed_at: string | null;
};

type MatchRow = {
  id: number;
  kind: "must" | "nice";
  requirement: string;
  verdict: "met" | "partial" | "missing";
  evidence: string | null;
  flag: string | null;
};
type Match = {
  status: string;
  score: number | null;
  must_met: number | null;
  must_total: number | null;
  nice_met: number | null;
  nice_total: number | null;
  results: MatchRow[] | null;
  failure_reason: string | null;
  provider: string | null;
  model: string | null;
  matched_at: string | null;
};

type Outcome = {
  recorded_at: string;
  outcome: string;
  basis: string;
  notes: string;
  recorded_by_name: string | null;
};

const MOVE_LABEL: Record<string, string> = {
  hr_screen: "Start HR screening",
  hr_shortlisted: "Add to shortlist",
  not_selected: "Mark as not selected",
};

function friendly(m: string) {
  const s = m.toLowerCase();
  if (s.includes("not allowed"))
    return "This application has already changed stage. Reload the page and try again.";
  if (s.includes("reason is required"))
    return "A reason is required for this move.";
  if (s.includes("suitable screening outcome"))
    return 'Record a "Suitable" screening outcome (with notes) before adding this candidate to the shortlist.';
  return "Could not move the application. Please try again.";
}

async function errorText(error: unknown): Promise<string> {
  try {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      const body = await res.json();
      if (body?.error) return String(body.error);
    }
  } catch {
    /* fall through */
  }
  return "The analysis service is unavailable. Please try again.";
}

function Detail() {
  const id = useSearchParams().get("id");
  const [app, setApp] = useState<App | null>(null);
  const [hist, setHist] = useState<Hist[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [ai, setAi] = useState<Ai | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchMsg, setMatchMsg] = useState("");
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [pending, setPending] = useState<Move | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [aiMsg, setAiMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [cvUrl, setCvUrl] = useState("");
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [outKind, setOutKind] = useState("");
  const [outNotes, setOutNotes] = useState("");
  const [outMsg, setOutMsg] = useState("");
  const [outBusy, setOutBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setState("missing");
      return;
    }
    const [a, h, p, mt, oc] = await Promise.all([
      supabase.rpc("hr_get_application", { p_id: id }),
      supabase.rpc("hr_application_history", { p_id: id }),
      supabase.rpc("hr_get_ai_profile", { p_id: id }),
      supabase.rpc("hr_get_match", { p_id: id }),
      supabase.rpc("hr_application_outcomes", { p_id: id }),
    ]);
    const row = (a.data as App[] | null)?.[0];
    if (a.error || !row) {
      setState("missing");
      return;
    }
    const m = await supabase.rpc("allowed_moves", { p_stage: row.status });
    setApp(row);
    setHist((h.data as Hist[]) ?? []);
    setMoves((m.data as Move[]) ?? []);
    setAi((p.data as Ai[] | null)?.[0] ?? null);
    setMatch((mt.data as Match[] | null)?.[0] ?? null);
    setOutcomes((oc.data as Outcome[]) ?? []);
    setState("ok");
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function doMove(m: Move) {
    if (!app) return;
    if (m.reason_required && !reason.trim()) {
      setMsg("Enter a reason for this move.");
      return;
    }
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("move_application_stage", {
      p_application_id: app.application_id,
      p_to_stage: m.to_stage,
      p_reason: reason.trim() || null,
    });
    setBusy(false);
    if (error) {
      console.error(error);
      setMsg(friendly(error.message));
      return;
    }
    setPending(null);
    setReason("");
    setCvUrl("");
    await load();
  }

  function choose(m: Move) {
    setMsg("");
    if (m.reason_required) setPending(m);
    else void doMove(m);
  }

  async function prepareCv() {
    if (!app) return;
    const { data, error } = await supabase.storage
      .from("cvs")
      .createSignedUrl(app.cv_path, 60);
    if (error || !data) {
      console.error(error);
      setMsg("Could not open the CV file.");
      return;
    }
    setCvUrl(data.signedUrl);
  }

  async function runAi() {
    if (!app) return;
    setAiMsg("");
    setAiBusy(true);
    const { error } = await supabase.functions.invoke("parse-cv", {
      body: { application_id: app.application_id },
    });
    if (error) setAiMsg(await errorText(error));
    setAiBusy(false);
    await load();
  }

  async function runMatch() {
    if (!app) return;
    setMatchMsg("");
    setMatchBusy(true);
    const { error } = await supabase.functions.invoke("match-cv", {
      body: { application_id: app.application_id },
    });
    if (error) setMatchMsg(await errorText(error));
    setMatchBusy(false);
    await load();
  }

  async function recordOutcome() {
    if (!app) return;
    if (!outKind) {
      setOutMsg("Choose an outcome.");
      return;
    }
    if (outNotes.trim().length < 10) {
      setOutMsg("Write notes of at least 10 characters.");
      return;
    }
    setOutMsg("");
    setOutBusy(true);
    const { error } = await supabase.rpc("record_screening_outcome", {
      p_application_id: app.application_id,
      p_outcome: outKind,
      p_notes: outNotes.trim(),
    });
    setOutBusy(false);
    if (error) {
      console.error(error);
      setOutMsg("Could not record the outcome. Please try again.");
      return;
    }
    setOutKind("");
    setOutNotes("");
    await load();
  }

  if (state === "loading") return <p className="p-8">Loading…</p>;
  if (state === "missing" || !app)
    return (
      <main className="p-8">
        <p role="alert">Application not found.</p>
        <Link href="/applications/">Back</Link>
      </main>
    );

  const prof = ai?.status === "parsed" ? ai.profile : null;

  return (
    <main className="p-8">
      <p>
        <Link href="/applications/">← All applications</Link>
      </p>
      <h1>{app.full_name}</h1>
      <p>
        Applied for {app.vacancy_title} on{" "}
        {new Date(app.applied_at).toLocaleString()}
      </p>
      <p>
        <strong>Stage: {STAGE[app.status] ?? app.status}</strong>
      </p>

      <h2>Contact</h2>
      <p>
        {app.email} · {app.phone}
      </p>

      <h2>AI consent</h2>
      <p>
        {app.ai_consent === null
          ? "Not recorded"
          : app.ai_consent
            ? "Agreed to AI-assisted screening"
            : "Declined – manual review only"}
        {app.consented_at &&
          ` (notice ${app.consent_notice_version}, ${new Date(app.consented_at).toLocaleString()})`}
      </p>

      <h2>CV</h2>
      <p>
        {app.cv_filename} · safety check:{" "}
        {CV_CHECK[app.cv_status] ?? app.cv_status}
      </p>
      {app.cv_status === "held" && (
        <p role="alert">
          The automatic safety check held this CV: {app.cv_hold_reason}. Open it
          with care, as it may contain hidden content.
        </p>
      )}
      {cvUrl ? (
        <p>
          <a href={cvUrl} target="_blank" rel="noopener noreferrer">
            Open CV (link valid for 1 minute)
          </a>
        </p>
      ) : (
        <p>
          <button onClick={prepareCv}>Get CV link</button>
        </p>
      )}

      <h2>AI analysis</h2>
      {app.ai_consent !== true && (
        <p>
          The candidate declined AI processing, so this application is reviewed
          manually. No AI analysis is run.
        </p>
      )}
      {app.ai_consent === true && app.cv_status !== "valid" && (
        <p>
          AI analysis is not available until the CV passes the safety check.
        </p>
      )}
      {app.ai_consent === true && app.cv_status === "valid" && (
        <>
          <p>
            Personal details are removed from the CV text before it is sent to
            the AI. The AI only summarises the CV. It never rejects, ranks or
            decides.
          </p>
          <button disabled={aiBusy} onClick={runAi}>
            {aiBusy ? "Analysing…" : ai ? "Run again" : "Run AI analysis"}
          </button>
        </>
      )}
      {aiMsg && <p role="alert">{aiMsg}</p>}
      {app.ai_consent === true && ai?.status === "failed" && (
        <p role="alert">
          Analysis failed: {ai.failure_reason}. You can run it again, or review
          the CV manually.
        </p>
      )}
      {app.ai_consent === true && prof && ai && (
        <div className="mt-4">
          <p>
            <em>
              AI-generated profile. Decision support only; check it against the
              CV.
            </em>
          </p>
          {prof.summary && <p>{prof.summary}</p>}
          {prof.total_experience_years !== null && (
            <p>Total experience: about {prof.total_experience_years} years</p>
          )}
          <h3>Skills</h3>
          <div className="flex flex-wrap gap-2">
            {prof.skills.map((s) => (
              <span key={s} className="rounded-full border px-3 py-1 text-sm">
                {s}
              </span>
            ))}
            {prof.skills.length === 0 && <span>None found</span>}
          </div>
          <h3>Experience</h3>
          {prof.experience.length === 0 ? (
            <p>None found</p>
          ) : (
            <ul>
              {prof.experience.map((e, i) => (
                <li key={i}>
                  {e.title}
                  {e.employer && ` · ${e.employer}`}
                  {e.years !== null && ` · ${e.years} yrs`}
                  {e.highlights.length > 0 && (
                    <ul>
                      {e.highlights.map((h, j) => (
                        <li key={j}>{h}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3>Education</h3>
          {prof.education.length === 0 ? (
            <p>None found</p>
          ) : (
            <ul>
              {prof.education.map((e, i) => (
                <li key={i}>
                  {e.level}
                  {e.field && ` – ${e.field}`}
                </li>
              ))}
            </ul>
          )}
          {prof.certifications.length > 0 && (
            <>
              <h3>Certifications</h3>
              <p>{prof.certifications.join(", ")}</p>
            </>
          )}
          {prof.languages.length > 0 && (
            <>
              <h3>Languages</h3>
              <p>{prof.languages.join(", ")}</p>
            </>
          )}
          <details className="mt-4">
            <summary>What the AI saw (anonymised text)</summary>
            <p>
              <small>
                Removed items:{" "}
                {Object.entries(ai.redactions ?? {})
                  .map(([k, v]) => `${k} ×${v}`)
                  .join(", ") || "none"}
                {" · "}Analysed by {ai.provider}/{ai.model}
                {ai.parsed_at &&
                  ` on ${new Date(ai.parsed_at).toLocaleString()}`}
              </small>
            </p>
            <pre className="whitespace-pre-wrap">{ai.blinded_text}</pre>
          </details>
        </div>
      )}

      <h2>Requirement match</h2>
      {app.ai_consent !== true && (
        <p>Not available: the candidate declined AI processing.</p>
      )}
      {app.ai_consent === true && ai?.status !== "parsed" && (
        <p>
          Run the AI analysis first, then match the CV to the vacancy
          requirements.
        </p>
      )}
      {app.ai_consent === true && ai?.status === "parsed" && (
        <>
          <p>
            Compares the anonymised CV with this vacancy&apos;s requirements. It
            is decision support only. It cannot shortlist, reject or select
            anyone.
          </p>
          <button disabled={matchBusy} onClick={runMatch}>
            {matchBusy
              ? "Matching…"
              : match?.status === "matched"
                ? "Run again"
                : "Match to requirements"}
          </button>
        </>
      )}
      {matchMsg && <p role="alert">{matchMsg}</p>}
      {match?.status === "failed" && (
        <p role="alert">
          Matching failed: {match.failure_reason}. You can run it again.
        </p>
      )}
      {match?.status === "matched" && match.results && (
        <div className="mt-4">
          <p>
            <strong>Match score: {Number(match.score).toFixed(2)} / 100</strong>{" "}
            (must-have {match.must_met}/{match.must_total} fully met ·
            nice-to-have {match.nice_met}/{match.nice_total} fully met)
          </p>
          <details>
            <summary>How the score is calculated</summary>
            <p>
              <small>
                Each requirement is met (1 point), partially met (0.5) or
                missing (0). Score = 70% × average of the must-have requirements
                + 30% × average of the nice-to-have requirements, out of 100.
                With no nice-to-haves, the score is the must-have average alone.
                Every quote is checked against the CV text. The AI does not set
                the score.
              </small>
            </p>
          </details>
          <table>
            <thead>
              <tr>
                <th>Requirement</th>
                <th>Type</th>
                <th>Result</th>
                <th>Evidence from the CV</th>
              </tr>
            </thead>
            <tbody>
              {match.results.map((m) => (
                <tr key={m.id}>
                  <td>{m.requirement}</td>
                  <td>{m.kind === "must" ? "Must-have" : "Nice-to-have"}</td>
                  <td>{VERDICT[m.verdict]}</td>
                  <td>
                    {m.evidence ? <em>&ldquo;{m.evidence}&rdquo;</em> : "—"}
                    {m.flag && (
                      <div role="alert">
                        <small>{m.flag}</small>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            <small>
              Matched by {match.provider}/{match.model}
              {match.matched_at &&
                ` on ${new Date(match.matched_at).toLocaleString()}`}
              . If you re-run the AI analysis, run the match again too.
            </small>
          </p>
        </div>
      )}

      <h2>Screening outcome</h2>
      {app.ai_consent !== true && (
        <p>
          <small>
            Manual review: the candidate declined AI processing, so no AI score
            exists.
          </small>
        </p>
      )}
      {["applied", "hr_screen", "hr_shortlisted"].includes(app.status) ? (
        <div className="my-2">
          <p>
            <label>
              Outcome{" "}
              <select
                value={outKind}
                onChange={(e) => setOutKind(e.target.value)}
              >
                <option value="">Select…</option>
                {Object.entries(OUTCOME).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </p>
          <p>
            <label>
              Notes (what you saw in the CV)
              <br />
              <textarea
                value={outNotes}
                onChange={(e) => setOutNotes(e.target.value)}
                rows={3}
                maxLength={2000}
              />
            </label>
          </p>
          <button disabled={outBusy} onClick={recordOutcome}>
            {outBusy ? "Saving…" : "Record outcome"}
          </button>
          {outMsg && <p role="alert">{outMsg}</p>}
        </div>
      ) : (
        <p>Screening outcomes can no longer be recorded at this stage.</p>
      )}
      {outcomes.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Outcome</th>
              <th>Basis</th>
              <th>By</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {outcomes.map((o, i) => (
              <tr key={i}>
                <td>{new Date(o.recorded_at).toLocaleString()}</td>
                <td>{OUTCOME[o.outcome] ?? o.outcome}</td>
                <td>{BASIS[o.basis] ?? o.basis}</td>
                <td>{o.recorded_by_name ?? "HR"}</td>
                <td>{o.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {app.status === "interview_invited" && (
        <InterviewScheduler
          applicationId={app.application_id}
          vacancyTitle={app.vacancy_title}
        />
      )}

      <h2>Move this application</h2>
      {moves.length === 0 && (
        <p>No further moves are available at this stage.</p>
      )}
      {!pending &&
        moves.map((m) => (
          <button key={m.to_stage} disabled={busy} onClick={() => choose(m)}>
            {MOVE_LABEL[m.to_stage] ?? STAGE[m.to_stage] ?? m.to_stage}
          </button>
        ))}
      {pending && (
        <div className="my-4 border p-4">
          <p>
            Reason (required) for: {STAGE[pending.to_stage] ?? pending.to_stage}
          </p>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
            rows={3}
          />
          <p>
            <button disabled={busy} onClick={() => doMove(pending)}>
              {busy ? "Saving…" : "Confirm"}
            </button>{" "}
            <button
              disabled={busy}
              onClick={() => {
                setPending(null);
                setReason("");
                setMsg("");
              }}
            >
              Cancel
            </button>
          </p>
        </div>
      )}
      {msg && <p role="alert">{msg}</p>}

      <h2>History</h2>
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>From</th>
            <th>To</th>
            <th>By</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {hist.map((h, i) => (
            <tr key={i}>
              <td>{new Date(h.changed_at).toLocaleString()}</td>
              <td>
                {h.from_stage ? (STAGE[h.from_stage] ?? h.from_stage) : "—"}
              </td>
              <td>{STAGE[h.to_stage] ?? h.to_stage}</td>
              <td>{h.changed_by_name ?? h.changed_role}</td>
              <td>{h.reason ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <Detail />
      </Suspense>
    </RoleGuard>
  );
}
