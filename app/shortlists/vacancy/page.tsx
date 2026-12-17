"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Award } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { HM_DECISION, OUTCOME } from "@/lib/labels";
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

type R = {
  application_id: string;
  full_name: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  match_score: number | null;
  must_met: number | null;
  must_total: number | null;
  nice_met: number | null;
  nice_total: number | null;
  rank_no: number | null;
  is_tied: boolean;
  latest_outcome: string | null;
  hm_decision: string | null;
};

function Shortlist() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [rows, setRows] = useState<R[] | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    if (!id) {
      setState("missing");
      return;
    }
    supabase
      .rpc("hm_shortlist", { p_vacancy_id: id })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setState("missing");
          return;
        }
        setRows(data as R[]);
        setState("ok");
      });
  }, [id]);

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

  if (state === "missing" || !rows) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">
              HR shortlist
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
                This vacancy is not available.
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  const anyTie = rows.some((r) => r.is_tied && r.hm_decision === null);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              HR shortlist
            </h1>
            <p className="text-sm text-muted-foreground">
              This is HR&apos;s shortlist. The ranking and scores are decision
              support only. You decide who to invite to interview.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/shortlists/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            My vacancies
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {anyTie && (
          <div
            role="status"
            className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground"
          >
            Candidates with equal results are marked Tied. The system does not
            choose between them: you decide, and you must record a reason for
            anyone you decide not to invite.
          </div>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                Shortlisted candidates
              </CardTitle>
            </div>
            <CardDescription>
              Click a candidate row to review details and record your hiring
              manager decision.
            </CardDescription>
          </CardHeader>

          <CardContent>
            {rows.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                HR has not shortlisted any candidates yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Candidate</TableHead>
                      <TableHead className="text-right">Score</TableHead>
                      <TableHead className="text-right">
                        Must-have met
                      </TableHead>
                      <TableHead className="text-right">
                        Nice-to-have met
                      </TableHead>
                      <TableHead>HR screening</TableHead>
                      <TableHead>Your decision</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => {
                      const href = `/shortlists/candidate/?id=${r.application_id}`;

                      return (
                        <TableRow
                          key={r.application_id}
                          role="link"
                          tabIndex={0}
                          onClick={() => router.push(href)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              router.push(href);
                            }
                          }}
                          className="cursor-pointer"
                        >
                          <TableCell className="font-mono tabular-nums font-medium">
                            {r.rank_no === null
                              ? "—"
                              : `${r.rank_no}${r.is_tied ? "=" : ""}`}
                            {r.is_tied && (
                              <Badge
                                variant="outline"
                                className="ml-1.5 text-[10px]"
                              >
                                Tied
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-medium">
                            <Link
                              href={href}
                              onClick={(e) => e.stopPropagation()}
                              className="underline-offset-4 hover:underline"
                            >
                              {r.full_name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums">
                            {r.match_score === null ? (
                              <span className="font-sans text-xs text-muted-foreground">
                                No AI score (manual review)
                              </span>
                            ) : (
                              Number(r.match_score).toFixed(2)
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums">
                            {r.must_met === null
                              ? "—"
                              : `${r.must_met}/${r.must_total}`}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums">
                            {r.nice_met === null
                              ? "—"
                              : `${r.nice_met}/${r.nice_total}`}
                          </TableCell>
                          <TableCell>
                            {r.latest_outcome ? (
                              <Badge variant="outline">
                                {OUTCOME[r.latest_outcome]}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {r.hm_decision ? (
                              <Badge variant="secondary">
                                {HM_DECISION[r.hm_decision]}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Awaiting your decision
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hiring_manager"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <Shortlist />
      </Suspense>
    </RoleGuard>
  );
}
