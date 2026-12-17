"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Award, ClipboardCheck, UserCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { OUTCOME, STAGE } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Vac = {
  id: string;
  title: string;
  status: string;
  hiring_manager_id: string | null;
};
type Hm = { id: string; full_name: string };
type R = {
  application_id: string;
  full_name: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  cv_status: string;
  match_score: number | null;
  must_met: number | null;
  must_total: number | null;
  nice_met: number | null;
  nice_total: number | null;
  rank_no: number | null;
  is_tied: boolean;
  latest_outcome: string | null;
};

const selectClassName =
  "flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const why = (r: R) =>
  r.ai_consent !== true
    ? "Declined AI – manual review"
    : r.cv_status !== "valid"
      ? "CV held or pending – manual review"
      : "Not analysed or matched yet";

function Screening() {
  const router = useRouter();
  const [vacs, setVacs] = useState<Vac[] | null>(null);
  const [vac, setVac] = useState("");
  const [rows, setRows] = useState<R[] | null>(null);
  const [target, setTarget] = useState(5);
  const [err, setErr] = useState("");
  const [hms, setHms] = useState<Hm[]>([]);
  const [hmSel, setHmSel] = useState("");
  const [hmMsg, setHmMsg] = useState("");
  const [hmBusy, setHmBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("vacancies")
      .select("id, title, status, hiring_manager_id")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setErr("Could not load vacancies.");
          return;
        }
        const list = (data as Vac[]) ?? [];
        setVacs(list);
        if (list.length) setVac(list[0].id);
      });
    supabase
      .rpc("hr_list_hiring_managers")
      .then(({ data }) => setHms((data as Hm[]) ?? []));
  }, []);

  useEffect(() => {
    if (!vac) return;
    setRows(null);
    supabase
      .rpc("hr_ranked_applications", { p_vacancy_id: vac })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setErr("Could not load candidates.");
          return;
        }
        setErr("");
        setRows(data as R[]);
      });
  }, [vac]);

  const current = vacs?.find((v) => v.id === vac);
  useEffect(() => {
    setHmSel(current?.hiring_manager_id ?? "");
    setHmMsg("");
  }, [vac, current?.hiring_manager_id]);

  async function assignHm() {
    setHmMsg("");
    setHmBusy(true);
    const { error } = await supabase.rpc("hr_set_hiring_manager", {
      p_vacancy_id: vac,
      p_manager_id: hmSel || null,
    });
    setHmBusy(false);
    if (error) {
      console.error(error);
      setHmMsg("Could not save the hiring manager.");
      return;
    }
    setVacs((list) =>
      (list ?? []).map((v) =>
        v.id === vac ? { ...v, hiring_manager_id: hmSel || null } : v,
      ),
    );
    setHmMsg("Saved.");
  }

  const ranked = useMemo(
    () => (rows ?? []).filter((r) => r.rank_no !== null),
    [rows],
  );
  const manual = useMemo(
    () =>
      (rows ?? []).filter(
        (r) => r.rank_no === null && r.status !== "not_selected",
      ),
    [rows],
  );
  const rejected = useMemo(
    () => (rows ?? []).filter((r) => r.status === "not_selected"),
    [rows],
  );
  const within = ranked.filter((r) => (r.rank_no as number) <= target);
  const tieAtCutoff = within.length > target;
  const edgeRank = within.length ? within[within.length - 1].rank_no : null;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Screening and shortlist
            </h1>
            <p className="text-sm text-muted-foreground">
              The ranking is decision support only. It cannot shortlist or
              reject anyone. Open a candidate to record your screening outcome
              and to shortlist.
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

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {err && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {err}
          </div>
        )}

        {!vacs && !err && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        )}

        {vacs && vacs.length === 0 && (
          <Card>
            <CardContent className="py-8 text-sm text-muted-foreground">
              No vacancies yet.
            </CardContent>
          </Card>
        )}

        {vacs && vacs.length > 0 && (
          <>
            {/* Vacancy selector, target size, and HM assignment */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base font-semibold">
                    Vacancy &amp; review assignment
                  </CardTitle>
                </div>
                <CardDescription>
                  Select a vacancy, set the target shortlist cut-off, and assign
                  a hiring manager.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-end gap-4">
                  <div className="min-w-60 flex-1 space-y-1.5">
                    <Label htmlFor="screening-vacancy">Vacancy</Label>
                    <select
                      id="screening-vacancy"
                      value={vac}
                      onChange={(e) => setVac(e.target.value)}
                      className={`${selectClassName} w-full`}
                    >
                      {vacs.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.title} ({v.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="w-36 space-y-1.5">
                    <Label htmlFor="screening-target">
                      Target shortlist size
                    </Label>
                    <Input
                      id="screening-target"
                      type="number"
                      min={1}
                      max={200}
                      value={target}
                      onChange={(e) =>
                        setTarget(
                          Math.min(
                            200,
                            Math.max(1, Number(e.target.value) || 1),
                          ),
                        )
                      }
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-56 flex-1 space-y-1.5">
                      <Label htmlFor="screening-hm">
                        Hiring manager for this vacancy
                      </Label>
                      <select
                        id="screening-hm"
                        value={hmSel}
                        onChange={(e) => setHmSel(e.target.value)}
                        className={`${selectClassName} w-full`}
                      >
                        <option value="">Not assigned</option>
                        {hms.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.full_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        hmBusy || hmSel === (current?.hiring_manager_id ?? "")
                      }
                      onClick={assignHm}
                    >
                      {hmBusy ? "Saving…" : "Save"}
                    </Button>
                  </div>

                  {!current?.hiring_manager_id && (
                    <p role="status" className="text-xs text-muted-foreground">
                      No hiring manager is assigned, so nobody can review this
                      shortlist or invite candidates yet.
                    </p>
                  )}
                  {hmMsg && (
                    <p role="status" className="text-xs font-medium">
                      {hmMsg}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {!rows && !err && (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Loading candidates…
                </CardContent>
              </Card>
            )}

            {rows && (
              <>
                {/* Ranked candidates */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 text-muted-foreground" />
                      <CardTitle className="text-base font-semibold">
                        Ranked candidates (AI-assisted, consented)
                      </CardTitle>
                    </div>
                    <CardDescription>
                      Equal scores share a rank. Ties are broken only by
                      must-haves fully met, then nice-to-haves fully met.
                      Candidates still equal are shown as tied, listed by
                      application time, which has no ranking meaning.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {ranked.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No candidates have been matched yet.
                      </p>
                    ) : (
                      <>
                        {tieAtCutoff && (
                          <p
                            role="status"
                            className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground"
                          >
                            {within.length} candidates are shown within a target
                            of {target}, because of ties at rank {edgeRank}.
                            Everyone tied is shown, and the system does not
                            choose between them.
                          </p>
                        )}

                        <div className="overflow-x-auto rounded-md border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Rank</TableHead>
                                <TableHead>Candidate</TableHead>
                                <TableHead className="text-right">
                                  Score
                                </TableHead>
                                <TableHead className="text-right">
                                  Must-have met
                                </TableHead>
                                <TableHead className="text-right">
                                  Nice-to-have met
                                </TableHead>
                                <TableHead>Stage</TableHead>
                                <TableHead>Screening outcome</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {ranked.map((r, i) => {
                                const prev = i > 0 ? ranked[i - 1] : null;
                                const cut =
                                  prev &&
                                  (prev.rank_no as number) <= target &&
                                  (r.rank_no as number) > target;
                                const href = `/applications/view/?id=${r.application_id}`;

                                return (
                                  <React.Fragment key={r.application_id}>
                                    {cut && (
                                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                                        <TableCell
                                          colSpan={7}
                                          className="py-2 text-center text-xs italic text-muted-foreground"
                                        >
                                          — target of {target} reached;
                                          candidates below are beyond the
                                          cut-off —
                                        </TableCell>
                                      </TableRow>
                                    )}
                                    <TableRow
                                      role="link"
                                      tabIndex={0}
                                      onClick={() => router.push(href)}
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === "Enter" ||
                                          e.key === " "
                                        ) {
                                          e.preventDefault();
                                          router.push(href);
                                        }
                                      }}
                                      className="cursor-pointer"
                                    >
                                      <TableCell className="font-mono tabular-nums font-medium">
                                        {r.rank_no}
                                        {r.is_tied ? "=" : ""}{" "}
                                        {r.is_tied && (
                                          <Badge
                                            variant="outline"
                                            className="ml-1 text-[10px]"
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
                                        {Number(r.match_score).toFixed(2)}
                                      </TableCell>
                                      <TableCell className="text-right font-mono tabular-nums">
                                        {r.must_met}/{r.must_total}
                                      </TableCell>
                                      <TableCell className="text-right font-mono tabular-nums">
                                        {r.nice_met}/{r.nice_total}
                                      </TableCell>
                                      <TableCell>
                                        <Badge variant="outline">
                                          {STAGE[r.status] ?? r.status}
                                        </Badge>
                                      </TableCell>
                                      <TableCell>
                                        {r.latest_outcome ? (
                                          <Badge variant="secondary">
                                            {OUTCOME[r.latest_outcome]}
                                          </Badge>
                                        ) : (
                                          <span className="text-muted-foreground">
                                            —
                                          </span>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                  </React.Fragment>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                {/* Manual review */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-muted-foreground" />
                      <CardTitle className="text-base font-semibold">
                        Manual review (no AI score)
                      </CardTitle>
                    </div>
                    <CardDescription>
                      Candidates without an AI match score who require manual HR
                      screening.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {manual.length === 0 ? (
                      <p className="text-sm text-muted-foreground">None.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Candidate</TableHead>
                              <TableHead>Reason</TableHead>
                              <TableHead>Applied</TableHead>
                              <TableHead>Stage</TableHead>
                              <TableHead>Screening outcome</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {manual.map((r) => {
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
                                  <TableCell className="text-muted-foreground">
                                    {why(r)}
                                  </TableCell>
                                  <TableCell className="tabular-nums text-muted-foreground">
                                    {new Date(
                                      r.applied_at,
                                    ).toLocaleDateString()}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant="outline">
                                      {STAGE[r.status] ?? r.status}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>
                                    {r.latest_outcome ? (
                                      <Badge variant="secondary">
                                        {OUTCOME[r.latest_outcome]}
                                      </Badge>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        —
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

                {/* Not selected */}
                {rejected.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">
                        Not selected
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="list-disc space-y-1.5 pl-5 text-sm">
                        {rejected.map((r) => (
                          <li key={r.application_id}>
                            <Link
                              href={`/applications/view/?id=${r.application_id}`}
                              className="underline-offset-4 hover:underline"
                            >
                              {r.full_name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <Screening />
    </RoleGuard>
  );
}
