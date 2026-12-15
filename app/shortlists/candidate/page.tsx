"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { BASIS, CV_CHECK, OUTCOME, STAGE, VERDICT } from "@/lib/labels";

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
type MatchRow = {
  id: number;
  kind: "must" | "nice";
  requirement: string;
  verdict: "met" | "partial" | "missing";
  evidence: string | null;
  flag: string | null;
};
type Match = {
  score: number;
  must_met: number;
  must_total: number;
  nice_met: number;
  nice_total: number;
  results: MatchRow[];
};
type Cand = {
  application_id: string;
  vacancy_id: string;
  vacancy_title: string;
  full_name: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  cv_path: string;
  cv_filename: string;
  cv_status: string;
  outcomes: {
    recorded_at: string;
    outcome: string;
    basis: string;
    notes: string;
  }[];
  ai_profile: Profile | null;
  match: Match | null;
};
type Move = { to_stage: string; reason_required: boolean };

const LABEL = (to: string) =>
  to === "interview_invited"
    ? "Invite to interview"
    : to === "not_selected"
      ? "Do not invite"
      : to === "hr_shortlisted"
        ? "Undo invitation"
        : to;

function friendly(m: string) {
  const s = m.toLowerCase();
  if (s.includes("not allowed"))
    return "This candidate has already changed stage. Reload the page and try again.";
  if (s.includes("reason is required"))
    return "A reason is required for this move.";
  return "Could not save your decision. Please try again.";
}

function Detail() {
  const id = useSearchParams().get("id");
  const [c, setC] = useState<Cand | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [pending, setPending] = useState<Move | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [cvUrl, setCvUrl] = useState("");

  const load = useCallback(async () => {
    if (!id) {
      setState("missing");
      return;
    }
    const { data, error } = await supabase.rpc("hm_candidate", {
      p_application_id: id,
    });
    const row = (data as Cand[] | null)?.[0];
    if (error || !row) {
      setState("missing");
      return;
    }
    const m = await supabase.rpc("allowed_moves", { p_stage: row.status });
    setC(row);
    setMoves((m.data as Move[]) ?? []);
    setState("ok");
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function doMove(m: Move) {
    if (!c) return;
    if (m.reason_required && !reason.trim()) {
      setMsg("Enter a reason for this decision.");
      return;
    }
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("move_application_stage", {
      p_application_id: c.application_id,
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
    await load();
  }

  function choose(m: Move) {
    setMsg("");
    if (m.reason_required) setPending(m);
    else void doMove(m);
  }

  async function prepareCv() {
    if (!c) return;
    const { data, error } = await supabase.storage
      .from("cvs")
      .createSignedUrl(c.cv_path, 60);
    if (error || !data) {
      console.error(error);
      setMsg("Could not open the CV file.");
      return;
    }
    setCvUrl(data.signedUrl);
  }

  if (state === "loading") return <p className="p-8">Loading…</p>;
  if (state === "missing" || !c)
    return (
      <main className="p-8">
        <p role="alert">Candidate not available.</p>
        <Link href="/shortlists/">Back</Link>
      </main>
    );

  const prof = c.ai_profile;
  const m = c.match;

  return (
    <main className="p-8">
      <p>
        <Link href={`/shortlists/vacancy/?id=${c.vacancy_id}`}>
          ← Shortlist for {c.vacancy_title}
        </Link>
      </p>
      <h1>{c.full_name}</h1>
      <p>
        <strong>Stage: {STAGE[c.status] ?? c.status}</strong>
      </p>

      <h2>HR screening</h2>
      {c.outcomes.length === 0 ? (
        <p>No screening notes.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Outcome</th>
              <th>Basis</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {c.outcomes.map((o, i) => (
              <tr key={i}>
                <td>{new Date(o.recorded_at).toLocaleString()}</td>
                <td>{OUTCOME[o.outcome] ?? o.outcome}</td>
                <td>{BASIS[o.basis] ?? o.basis}</td>
                <td>{o.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Requirement match</h2>
      {!m ? (
        <p>
          No AI match for this candidate (declined AI or not matched). Review
          the CV and HR notes.
        </p>
      ) : (
        <>
          <p>
            <strong>Match score: {Number(m.score).toFixed(2)} / 100</strong>{" "}
            (must-have {m.must_met}/{m.must_total} · nice-to-have {m.nice_met}/
            {m.nice_total}). Decision support only.
          </p>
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
              {m.results.map((r) => (
                <tr key={r.id}>
                  <td>{r.requirement}</td>
                  <td>{r.kind === "must" ? "Must-have" : "Nice-to-have"}</td>
                  <td>{VERDICT[r.verdict]}</td>
                  <td>
                    {r.evidence ? <em>&ldquo;{r.evidence}&rdquo;</em> : "—"}
                    {r.flag && (
                      <div>
                        <small>{r.flag}</small>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {prof && (
        <>
          <h2>AI profile (anonymised)</h2>
          <p>
            <em>AI-generated. Check it against the CV.</em>
          </p>
          {prof.summary && <p>{prof.summary}</p>}
          {prof.total_experience_years !== null && (
            <p>Total experience: about {prof.total_experience_years} years</p>
          )}
          <div className="flex flex-wrap gap-2">
            {prof.skills.map((s) => (
              <span key={s} className="rounded-full border px-3 py-1 text-sm">
                {s}
              </span>
            ))}
          </div>
          {prof.education.length > 0 && (
            <ul>
              {prof.education.map((e, i) => (
                <li key={i}>
                  {e.level}
                  {e.field && ` – ${e.field}`}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <h2>CV</h2>
      <p>
        {c.cv_filename} · safety check: {CV_CHECK[c.cv_status] ?? c.cv_status}
      </p>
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

      <h2>Your decision</h2>
      {moves.length === 0 && <p>No decision is available at this stage.</p>}
      {!pending &&
        moves.map((mv) => (
          <button key={mv.to_stage} disabled={busy} onClick={() => choose(mv)}>
            {LABEL(mv.to_stage)}
          </button>
        ))}
      {pending && (
        <div className="my-4 border p-4">
          <p>Reason (required) for: {LABEL(pending.to_stage)}</p>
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
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hiring_manager"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <Detail />
      </Suspense>
    </RoleGuard>
  );
}
