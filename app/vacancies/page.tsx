"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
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

type Vac = {
  id: string;
  requisition_id: string;
  title: string;
  status: string;
  location: string;
  closing_date: string;
};
type Req = {
  id: string;
  role_title: string;
  role_level: string;
  headcount: number;
  needed_by: string;
  submitted_by_name: string | null;
};
type Action = "publish" | "unpublish" | "close";

const todayLK = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

function statusLabel(v: Vac) {
  if (v.status === "draft") return "Draft";
  if (v.status === "closed") return "Closed";
  return v.closing_date >= todayLK()
    ? "Published – accepting applications"
    : "Published – past closing date";
}

function statusBadgeVariant(
  v: Vac,
): "default" | "secondary" | "outline" | "destructive" {
  if (v.status === "closed") return "secondary";
  if (v.status === "draft") return "outline";
  return v.closing_date >= todayLK() ? "default" : "destructive";
}

function friendly(msg: string) {
  if (msg.includes("Closing date has passed"))
    return "The closing date has passed. Edit the vacancy and choose a new closing date before publishing.";
  if (msg.includes("already has applications"))
    return "This vacancy already has applications, so it can't be unpublished or edited. You can close it instead.";
  if (msg.includes("already closed")) return "This vacancy is already closed.";
  return "Could not update the vacancy. Please try again.";
}

function List() {
  const [vacs, setVacs] = useState<Vac[] | null>(null);
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [v, r] = await Promise.all([
      supabase
        .from("vacancies")
        .select("id, requisition_id, title, status, location, closing_date")
        .order("created_at", { ascending: false }),
      supabase
        .from("requisitions")
        .select(
          "id, role_title, role_level, headcount, needed_by, submitted_by_name",
        )
        .eq("status", "submitted")
        .order("submitted_at", { ascending: false }),
    ]);
    if (v.error || r.error) {
      console.error(v.error ?? r.error);
      setErr("Could not load data.");
      return;
    }
    setVacs(v.data as Vac[]);
    setReqs(r.data as Req[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(v: Vac, action: Action) {
    if (
      action === "close" &&
      !window.confirm(
        `Close "${v.title}"? A closed vacancy cannot be reopened.`,
      )
    )
      return;
    setErr("");
    setBusyId(v.id);
    const { error } = await supabase.rpc("change_vacancy_status", {
      p_id: v.id,
      p_action: action,
      p_reason: null,
    });
    setBusyId(null);
    if (error) {
      console.error(error);
      setErr(friendly(error.message));
      return;
    }
    await load();
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">Vacancies</h1>
            <p className="text-sm text-muted-foreground">
              Convert submitted requisitions and manage publishing status.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/dashboard/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to dashboard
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

        {!err && (!vacs || !reqs) && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        )}

        {vacs && reqs && (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Requisitions waiting for a vacancy
                </CardTitle>
                <CardDescription>
                  Submitted staffing requisitions ready to turn into job
                  postings.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {reqs.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">None.</p>
                ) : (
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Role</TableHead>
                          <TableHead>Level</TableHead>
                          <TableHead>Headcount</TableHead>
                          <TableHead>Needed by</TableHead>
                          <TableHead>Submitted by</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reqs.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-medium">
                              {r.role_title}
                            </TableCell>
                            <TableCell className="capitalize">
                              {r.role_level}
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {r.headcount}
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {r.needed_by}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {r.submitted_by_name ?? "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                nativeButton={false}
                                render={
                                  <Link
                                    href={`/vacancies/new/?requisition=${r.id}`}
                                  />
                                }
                              >
                                Create vacancy
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  My vacancies
                </CardTitle>
                <CardDescription>
                  Draft, published, and closed vacancies with status controls.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {vacs.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">
                    No vacancies yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Title</TableHead>
                          <TableHead>Location</TableHead>
                          <TableHead>Closing date</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {vacs.map((v) => (
                          <TableRow key={v.id}>
                            <TableCell className="font-medium">
                              {v.title}
                            </TableCell>
                            <TableCell>{v.location}</TableCell>
                            <TableCell className="tabular-nums">
                              {v.closing_date}
                            </TableCell>
                            <TableCell>
                              <Badge variant={statusBadgeVariant(v)}>
                                {statusLabel(v)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                {v.status === "draft" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      nativeButton={false}
                                      render={
                                        <Link
                                          href={`/vacancies/edit/?id=${v.id}`}
                                        />
                                      }
                                    >
                                      Edit
                                    </Button>
                                    <Button
                                      size="sm"
                                      disabled={busyId === v.id}
                                      onClick={() => act(v, "publish")}
                                    >
                                      Publish
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      disabled={busyId === v.id}
                                      onClick={() => act(v, "close")}
                                    >
                                      Close
                                    </Button>
                                  </>
                                )}
                                {v.status === "published" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={busyId === v.id}
                                      onClick={() => act(v, "unpublish")}
                                    >
                                      Unpublish to edit
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      disabled={busyId === v.id}
                                      onClick={() => act(v, "close")}
                                    >
                                      Close
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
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
