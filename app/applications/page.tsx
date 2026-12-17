"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { AI_STATUS, CV_CHECK, STAGE } from "@/lib/labels";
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

type Row = {
  application_id: string;
  vacancy_id: string;
  vacancy_title: string;
  status: string;
  applied_at: string;
  full_name: string;
  ai_consent: boolean | null;
  cv_status: string;
  cv_hold_reason: string | null;
  ai_status: string;
  match_score: number | null;
};

const selectClassName =
  "flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function cvBadgeVariant(
  cvStatus: string,
): "default" | "secondary" | "outline" | "destructive" {
  if (cvStatus === "passed" || cvStatus === "valid") return "secondary";
  if (cvStatus === "held" || cvStatus === "held_for_review")
    return "destructive";
  return "outline";
}

function List() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [vac, setVac] = useState("");
  const [stage, setStage] = useState("");
  const [sort, setSort] = useState<"applied" | "score">("applied");

  useEffect(() => {
    supabase.rpc("hr_list_applications").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load applications.");
        return;
      }
      setRows(data as Row[]);
    });
  }, []);

  const vacancies = useMemo(() => {
    const m = new Map<string, string>();
    rows?.forEach((r) => m.set(r.vacancy_id, r.vacancy_title));
    return [...m.entries()];
  }, [rows]);

  const shown = (rows ?? [])
    .filter(
      (r) => (!vac || r.vacancy_id === vac) && (!stage || r.status === stage),
    )
    .sort((a, b) =>
      sort === "score"
        ? Number(b.match_score ?? -1) - Number(a.match_score ?? -1)
        : 0,
    );

  const hasFilters = Boolean(vac || stage);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Applications
            </h1>
            <p className="text-sm text-muted-foreground">
              Review candidate applications, pipeline stages, CV checks, and
              match scores.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Dashboard
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-8">
        {err && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {err}
          </div>
        )}

        {!rows && !err && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        )}

        {rows && (
          <Card>
            <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="text-base font-semibold">
                  Candidate pipeline
                </CardTitle>
                <CardDescription>
                  Showing {shown.length} of {rows.length}{" "}
                  {rows.length === 1 ? "application" : "applications"}.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="filter-vacancy"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Vacancy
                  </label>
                  <select
                    id="filter-vacancy"
                    value={vac}
                    onChange={(e) => setVac(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">All</option>
                    {vacancies.map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="filter-stage"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Stage
                  </label>
                  <select
                    id="filter-stage"
                    value={stage}
                    onChange={(e) => setStage(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="">All</option>
                    {Object.entries(STAGE).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sort-applications"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Sort by
                  </label>
                  <select
                    id="sort-applications"
                    value={sort}
                    onChange={(e) =>
                      setSort(e.target.value as "applied" | "score")
                    }
                    className={selectClassName}
                  >
                    <option value="applied">Newest first</option>
                    <option value="score">Match score (high to low)</option>
                  </select>
                </div>

                {hasFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setVac("");
                      setStage("");
                    }}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent>
              {shown.length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">
                  No applications found.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Candidate</TableHead>
                        <TableHead>Vacancy</TableHead>
                        <TableHead>Applied</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead>AI consent</TableHead>
                        <TableHead>CV safety check</TableHead>
                        <TableHead>AI analysis</TableHead>
                        <TableHead className="text-right">
                          Match score
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shown.map((r) => {
                        const href = `/applications/view/?id=${r.application_id}`;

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
                            <TableCell className="font-medium">
                              <Link
                                href={href}
                                onClick={(e) => e.stopPropagation()}
                                className="underline-offset-4 hover:underline"
                              >
                                {r.full_name}
                              </Link>
                            </TableCell>
                            <TableCell>{r.vacancy_title}</TableCell>
                            <TableCell className="tabular-nums text-muted-foreground">
                              {new Date(r.applied_at).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {STAGE[r.status] ?? r.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {r.ai_consent === null
                                ? "—"
                                : r.ai_consent
                                  ? "Yes"
                                  : "No – manual review"}
                            </TableCell>
                            <TableCell>
                              <Badge variant={cvBadgeVariant(r.cv_status)}>
                                {CV_CHECK[r.cv_status] ?? r.cv_status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {AI_STATUS[r.ai_status] ?? r.ai_status}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {r.match_score === null
                                ? "—"
                                : Number(r.match_score).toFixed(2)}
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
        )}
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <List />
    </RoleGuard>
  );
}
