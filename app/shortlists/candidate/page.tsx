"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Sparkles,
  Target,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { BASIS, CV_CHECK, OUTCOME, STAGE, VERDICT } from "@/lib/labels";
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

const textareaClassName =
  "flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function friendly(m: string) {
  const s = m.toLowerCase();
  if (s.includes("not allowed"))
    return "This candidate has already changed stage. Reload the page and try again.";
  if (s.includes("reason is required"))
    return "A reason is required for this move.";
  return "Could not save your decision. Please try again.";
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

  if (state === "loading") {
    return (
      <main className="min-h-screen bg-background p-6 text-foreground md:p-10">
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

  if (state === "missing" || !c) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">
              Candidate review
            </h1>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/shortlists/" />}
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
                Candidate not available.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  const prof = c.ai_profile;
  const m = c.match;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">
                {c.full_name}
              </h1>
              <Badge variant="outline">{STAGE[c.status] ?? c.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Shortlisted for{" "}
              <span className="font-medium text-foreground">
                {c.vacancy_title}
              </span>
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={`/shortlists/vacancy/?id=${c.vacancy_id}`} />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Shortlist for {c.vacancy_title}
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* HR Screening */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                HR screening
              </CardTitle>
            </div>
            <CardDescription>
              Screening outcomes and notes recorded by HR.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {c.outcomes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No screening notes.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>Basis</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.outcomes.map((o, i) => (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {new Date(o.recorded_at).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {OUTCOME[o.outcome] ?? o.outcome}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {BASIS[o.basis] ?? o.basis}
                        </TableCell>
                        <TableCell className="text-sm">{o.notes}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
              Decision support only — review evidence against the CV.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!m ? (
              <p className="text-sm text-muted-foreground">
                No AI match for this candidate (declined AI or not matched).
                Review the CV and HR notes.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Match score:{" "}
                    <span className="font-mono tabular-nums">
                      {Number(m.score).toFixed(2)} / 100
                    </span>
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Must-have {m.must_met}/{m.must_total} · Nice-to-have{" "}
                    {m.nice_met}/{m.nice_total} · Decision support only.
                  </p>
                </div>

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
                      {m.results.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">
                            {r.requirement}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {r.kind === "must" ? "Must-have" : "Nice-to-have"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={verdictBadgeVariant(r.verdict)}>
                              {VERDICT[r.verdict]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {r.evidence ? (
                              <span className="italic text-muted-foreground">
                                &ldquo;{r.evidence}&rdquo;
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {r.flag && (
                              <div className="mt-1 text-xs text-destructive">
                                {r.flag}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* AI Profile (Anonymised) */}
        {prof && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">
                  AI profile (anonymised)
                </CardTitle>
              </div>
              <CardDescription>
                AI-generated. Check it against the CV.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
              <div className="flex flex-wrap gap-2">
                {prof.skills.map((s) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
              </div>
              {prof.education.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {prof.education.map((e, i) => (
                    <li key={i}>
                      {e.level}
                      {e.field && ` – ${e.field}`}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {/* CV */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">CV</CardTitle>
            </div>
            <CardDescription>
              Resume file and safety check status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{c.cv_filename}</span>
              <Badge
                variant={
                  c.cv_status === "valid"
                    ? "secondary"
                    : c.cv_status === "held"
                      ? "destructive"
                      : "outline"
                }
              >
                {CV_CHECK[c.cv_status] ?? c.cv_status}
              </Badge>
            </div>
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

        {/* Decision */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Your decision
            </CardTitle>
            <CardDescription>
              Invite the candidate to interview or record a decision.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {moves.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No decision is available at this stage.
              </p>
            )}
            {!pending && moves.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {moves.map((mv) => (
                  <Button
                    key={mv.to_stage}
                    type="button"
                    size="sm"
                    variant={
                      mv.to_stage === "not_selected"
                        ? "destructive"
                        : mv.to_stage === "hr_shortlisted"
                          ? "outline"
                          : "default"
                    }
                    disabled={busy}
                    onClick={() => choose(mv)}
                  >
                    {LABEL(mv.to_stage)}
                  </Button>
                ))}
              </div>
            )}
            {pending && (
              <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Reason (required) for: {LABEL(pending.to_stage)}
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
            {msg && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {msg}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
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
