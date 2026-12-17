"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { ARRANGEMENT, EMPLOYMENT, LEVEL } from "@/lib/labels";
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
  id: string;
  role_title: string;
  role_level: string;
  employment_type: string;
  work_arrangement: string;
  headcount: number;
  needed_by: string;
  status: string;
  submitted_at: string;
};

const STATUS: Record<string, string> = {
  submitted: "Submitted – waiting for HR",
  vacancy_created: "Vacancy created",
};

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase
      .from("requisitions")
      .select(
        "id, role_title, role_level, employment_type, work_arrangement, headcount, needed_by, status, submitted_at",
      )
      .order("submitted_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setErr("Could not load requisitions.");
          return;
        }
        setRows(data as Row[]);
      });
  }, []);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              My requisitions
            </h1>
            <p className="text-sm text-muted-foreground">
              Track submitted staffing requests and see which ones HR has turned
              into vacancies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/dashboard/" />}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Dashboard
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link href="/requisitions/new/" />}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New requisition
            </Button>
          </div>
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
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Submitted requisitions
              </CardTitle>
              <CardDescription>
                {rows.length === 0
                  ? "No requisitions submitted yet."
                  : `${rows.length} ${
                      rows.length === 1 ? "requisition" : "requisitions"
                    } ordered by most recently submitted.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {rows.length === 0 ? (
                <div className="flex flex-col items-start gap-3 py-4">
                  <p className="text-sm text-muted-foreground">
                    No requisitions yet.
                  </p>
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={<Link href="/requisitions/new/" />}
                  >
                    Create your first requisition
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Role</TableHead>
                        <TableHead>Level</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Arrangement</TableHead>
                        <TableHead>Headcount</TableHead>
                        <TableHead>Needed by</TableHead>
                        <TableHead>Submitted</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">
                            {r.role_title}
                          </TableCell>
                          <TableCell>
                            {LEVEL[r.role_level] ?? r.role_level}
                          </TableCell>
                          <TableCell>
                            {EMPLOYMENT[r.employment_type] ?? r.employment_type}
                          </TableCell>
                          <TableCell>
                            {ARRANGEMENT[r.work_arrangement] ??
                              r.work_arrangement}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {r.headcount}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {r.needed_by}
                          </TableCell>
                          <TableCell className="tabular-nums text-muted-foreground">
                            {new Date(r.submitted_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                r.status === "vacancy_created"
                                  ? "secondary"
                                  : "default"
                              }
                            >
                              {STATUS[r.status] ?? r.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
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
    <RoleGuard allow={["pm"]}>
      <List />
    </RoleGuard>
  );
}
