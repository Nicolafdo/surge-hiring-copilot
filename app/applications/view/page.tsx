"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  History,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { BASIS, CV_CHECK, OUTCOME, STAGE, VERDICT } from "@/lib/labels";
import InterviewScheduler from "@/lib/components/InterviewScheduler";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const textareaClassName =
  "flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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

function verdictBadgeVariant(
  verdict: MatchRow["verdict"],
): "default" | "secondary" | "outline" | "destructive" {
  if (verdict === "met") return "secondary";
  if (verdict === "partial") return "outline";
  return "destructive";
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

  if (state === "loading") {
    return (
      <main className="min-h-screen bg-background text-foreground p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  if (state === "missing" || !app) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">
              Application
            </h1>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/applications/" />}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
          </div>
        </header>
        <section className="mx-auto max-w-6xl px-6 py-8">
          <Card>
            <CardContent className="py-8">
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                Application not found.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  const prof = ai?.status === "parsed" ? ai.profile : null;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">
                {app.full_name}
              </h1>
              <Badge variant="outline">{STAGE[app.status] ?? app.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Applied for{" "}
              <span className="font-medium text-foreground">
                {app.vacancy_title}
              </span>{" "}
              on {new Date(app.applied_at).toLocaleString()}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/applications/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            All applications
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {msg && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {msg}
          </div>
        )}

        {/* Top Summary Row: Contact, Consent, CV */}
        <section className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Contact</CardTitle>
              <CardDescription>Candidate details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{app.email}</p>
              <p className="text-muted-foreground">{app.phone}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-sm font-semibold">
                  AI consent
                </CardTitle>
              </div>
              <CardDescription>Processing preference</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">
                {app.ai_consent === null
                  ? "Not recorded"
                  : app.ai_consent
                    ? "Agreed to AI-assisted screening"
                    : "Declined – manual review only"}
              </p>
              {app.consented_at && (
                <p className="text-xs text-muted-foreground">
                  Notice {app.consent_notice_version} ·{" "}
                  {new Date(app.consented_at).toLocaleString()}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-sm font-semibold">CV</CardTitle>
              </div>
              <CardDescription>Resume &amp; safety check</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{app.cv_filename}</span>
                <Badge
                  variant={
                    app.cv_status === "valid"
                      ? "secondary"
                      : app.cv_status === "held"
                        ? "destructive"
                        : "outline"
                  }
                >
                  {CV_CHECK[app.cv_status] ?? app.cv_status}
                </Badge>
              </div>

              {app.cv_status === "held" && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 p-2.5 text-xs text-destructive"
                >
                  The automatic safety check held this CV: {app.cv_hold_reason}.
                  Open it with care, as it may contain hidden content.
                </p>
              )}

              {cvUrl ? (
                <a
                  href={cvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4 hover:text-primary"
                >
                  Open CV (link valid for 1 minute)
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <Button size="sm" variant="outline" onClick={prepareCv}>
                  Get CV link
                </Button>
              )}
            </CardContent>
          </Card>
        </section>

        {/* AI Analysis */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                AI analysis
              </CardTitle>
            </div>
            <CardDescription>
              Decision support only — AI summarizes anonymised CV text and never
              ranks or decides.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {app.ai_consent !== true && (
              <p className="text-sm text-muted-foreground">
                The candidate declined AI processing, so this application is
                reviewed manually. No AI analysis is run.
              </p>
            )}
            {app.ai_consent === true && app.cv_status !== "valid" && (
              <p className="text-sm text-muted-foreground">
                AI analysis is not available until the CV passes the safety
                check.
              </p>
            )}
            {app.ai_consent === true && app.cv_status === "valid" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Personal details are removed from the CV text before it is
                  sent to the AI. The AI only summarises the CV. It never
                  rejects, ranks or decides.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={aiBusy}
                  onClick={runAi}
                >
                  {aiBusy ? "Analysing…" : ai ? "Run again" : "Run AI analysis"}
                </Button>
              </div>
            )}

            {aiMsg && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {aiMsg}
              </p>
            )}

            {app.ai_consent === true && ai?.status === "failed" && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                Analysis failed: {ai.failure_reason}. You can run it again, or
                review the CV manually.
              </p>
            )}

            {app.ai_consent === true && prof && ai && (
              <div className="space-y-5 border-t pt-4">
                <p className="text-xs italic text-muted-foreground">
                  AI-generated profile. Decision support only; check it against
                  the CV.
                </p>
                {prof.summary && (
                  <p className="text-sm leading-relaxed">{prof.summary}</p>
                )}
                {prof.total_experience_years !== null && (
                  <p className="text-sm text-muted-foreground">
                    Total experience:{" "}
                    <span className="font-medium text-foreground">
                      about {prof.total_experience_years} years
                    </span>
                  </p>
                )}

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">Skills</h3>
                  <div className="flex flex-wrap gap-2">
                    {prof.skills.map((s) => (
                      <Badge key={s} variant="secondary">
                        {s}
                      </Badge>
                    ))}
                    {prof.skills.length === 0 && (
                      <span className="text-sm text-muted-foreground">
                        None found
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">Experience</h3>
                  {prof.experience.length === 0 ? (
                    <p className="text-sm text-muted-foreground">None found</p>
                  ) : (
                    <ul className="list-disc space-y-2 pl-5 text-sm">
                      {prof.experience.map((e, i) => (
                        <li key={i}>
                          <span className="font-medium">{e.title}</span>
                          {e.employer && ` · ${e.employer}`}
                          {e.years !== null && ` · ${e.years} yrs`}
                          {e.highlights.length > 0 && (
                            <ul className="mt-1 list-circle space-y-1 pl-5 text-muted-foreground">
                              {e.highlights.map((h, j) => (
                                <li key={j}>{h}</li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">Education</h3>
                  {prof.education.length === 0 ? (
                    <p className="text-sm text-muted-foreground">None found</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-5 text-sm">
                      {prof.education.map((e, i) => (
                        <li key={i}>
                          {e.level}
                          {e.field && ` – ${e.field}`}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {prof.certifications.length > 0 && (
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Certifications</h3>
                    <p className="text-sm text-muted-foreground">
                      {prof.certifications.join(", ")}
                    </p>
                  </div>
                )}

                {prof.languages.length > 0 && (
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Languages</h3>
                    <p className="text-sm text-muted-foreground">
                      {prof.languages.join(", ")}
                    </p>
                  </div>
                )}

                <details className="rounded-lg border bg-muted/20 p-3">
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
                    What the AI saw (anonymised text)
                  </summary>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Removed items:{" "}
                    {Object.entries(ai.redactions ?? {})
                      .map(([k, v]) => `${k} ×${v}`)
                      .join(", ") || "none"}
                    {" · "}Analysed by {ai.provider}/{ai.model}
                    {ai.parsed_at &&
                      ` on ${new Date(ai.parsed_at).toLocaleString()}`}
                  </p>
                  <pre className="mt-2 whitespace-pre-wrap rounded-md border bg-background p-3 font-mono text-xs">
                    {ai.blinded_text}
                  </pre>
                </details>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Requirement Match */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                Requirement match
              </CardTitle>
            </div>
            <CardDescription>
              Compares anonymised CV evidence against vacancy requirements.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {app.ai_consent !== true && (
              <p className="text-sm text-muted-foreground">
                Not available: the candidate declined AI processing.
              </p>
            )}
            {app.ai_consent === true && ai?.status !== "parsed" && (
              <p className="text-sm text-muted-foreground">
                Run the AI analysis first, then match the CV to the vacancy
                requirements.
              </p>
            )}
            {app.ai_consent === true && ai?.status === "parsed" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Compares the anonymised CV with this vacancy&apos;s
                  requirements. It is decision support only. It cannot
                  shortlist, reject or select anyone.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={matchBusy}
                  onClick={runMatch}
                >
                  {matchBusy
                    ? "Matching…"
                    : match?.status === "matched"
                      ? "Run again"
                      : "Match to requirements"}
                </Button>
              </div>
            )}

            {matchMsg && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {matchMsg}
              </p>
            )}

            {match?.status === "failed" && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                Matching failed: {match.failure_reason}. You can run it again.
              </p>
            )}

            {match?.status === "matched" && match.results && (
              <div className="space-y-4 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Match score:{" "}
                    <span className="font-mono tabular-nums">
                      {Number(match.score).toFixed(2)} / 100
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Must-have {match.must_met}/{match.must_total} fully met ·
                    Nice-to-have {match.nice_met}/{match.nice_total} fully met
                  </p>
                </div>

                <details className="rounded-lg border bg-muted/20 p-3">
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
                    How the score is calculated
                  </summary>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    Each requirement is met (1 point), partially met (0.5) or
                    missing (0). Score = 70% × average of the must-have
                    requirements + 30% × average of the nice-to-have
                    requirements, out of 100. With no nice-to-haves, the score
                    is the must-have average alone. Every quote is checked
                    against the CV text. The AI does not set the score.
                  </p>
                </details>

                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Requirement</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead>Evidence from the CV</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {match.results.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">
                            {m.requirement}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {m.kind === "must" ? "Must-have" : "Nice-to-have"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={verdictBadgeVariant(m.verdict)}>
                              {VERDICT[m.verdict]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {m.evidence ? (
                              <span className="italic text-muted-foreground">
                                &ldquo;{m.evidence}&rdquo;
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {m.flag && (
                              <div
                                role="alert"
                                className="mt-1 text-xs text-destructive"
                              >
                                {m.flag}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <p className="text-xs text-muted-foreground">
                  Matched by {match.provider}/{match.model}
                  {match.matched_at &&
                    ` on ${new Date(match.matched_at).toLocaleString()}`}
                  . If you re-run the AI analysis, run the match again too.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Screening Outcome */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                Screening outcome
              </CardTitle>
            </div>
            <CardDescription>
              Record HR screening notes and decision basis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {app.ai_consent !== true && (
              <p className="text-xs text-muted-foreground">
                Manual review: the candidate declined AI processing, so no AI
                score exists.
              </p>
            )}

            {["applied", "hr_screen", "hr_shortlisted"].includes(app.status) ? (
              <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
                <div className="space-y-2">
                  <label
                    htmlFor="outcome-select"
                    className="text-xs font-medium text-foreground"
                  >
                    Outcome
                  </label>
                  <select
                    id="outcome-select"
                    value={outKind}
                    onChange={(e) => setOutKind(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">Select…</option>
                    {Object.entries(OUTCOME).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="outcome-notes"
                    className="text-xs font-medium text-foreground"
                  >
                    Notes (what you saw in the CV)
                  </label>
                  <textarea
                    id="outcome-notes"
                    value={outNotes}
                    onChange={(e) => setOutNotes(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    className={textareaClassName}
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={outBusy}
                  onClick={recordOutcome}
                >
                  {outBusy ? "Saving…" : "Record outcome"}
                </Button>

                {outMsg && (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {outMsg}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Screening outcomes can no longer be recorded at this stage.
              </p>
            )}

            {outcomes.length > 0 && (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>Basis</TableHead>
                      <TableHead>By</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {outcomes.map((o, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {new Date(o.recorded_at).toLocaleString()}
                        </TableCell>
                        <TableCell className="font-medium">
                          {OUTCOME[o.outcome] ?? o.outcome}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {BASIS[o.basis] ?? o.basis}
                        </TableCell>
                        <TableCell>{o.recorded_by_name ?? "HR"}</TableCell>
                        <TableCell className="text-sm">{o.notes}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {app.status === "interview_invited" && (
          <Card>
            <CardContent className="pt-6">
              <InterviewScheduler
                applicationId={app.application_id}
                vacancyTitle={app.vacancy_title}
              />
            </CardContent>
          </Card>
        )}

        {/* Stage Movement */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Move this application
            </CardTitle>
            <CardDescription>
              Advance or close the candidate&apos;s stage in the pipeline.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {moves.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No further moves are available at this stage.
              </p>
            )}

            {!pending && moves.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {moves.map((m) => (
                  <Button
                    key={m.to_stage}
                    type="button"
                    size="sm"
                    variant={
                      m.to_stage === "not_selected" ? "destructive" : "default"
                    }
                    disabled={busy}
                    onClick={() => choose(m)}
                  >
                    {MOVE_LABEL[m.to_stage] ?? STAGE[m.to_stage] ?? m.to_stage}
                  </Button>
                ))}
              </div>
            )}

            {pending && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Reason (required) for:{" "}
                  {STAGE[pending.to_stage] ?? pending.to_stage}
                </p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  className={textareaClassName}
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => doMove(pending)}
                  >
                    {busy ? "Saving…" : "Confirm"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setPending(null);
                      setReason("");
                      setMsg("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stage History */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">History</CardTitle>
            </div>
            <CardDescription>
              Audit trail of stage transitions for this application.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>By</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hist.map((h, i) => (
                    <TableRow key={i}>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {new Date(h.changed_at).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {h.from_stage
                          ? (STAGE[h.from_stage] ?? h.from_stage)
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {STAGE[h.to_stage] ?? h.to_stage}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {h.changed_by_name ?? h.changed_role}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {h.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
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
