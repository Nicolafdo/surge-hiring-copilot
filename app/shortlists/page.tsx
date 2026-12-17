"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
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

type V = {
  vacancy_id: string;
  title: string;
  status: string;
  closing_date: string;
  awaiting: number;
  invited: number;
};

function List() {
  const router = useRouter();
  const [rows, setRows] = useState<V[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("hm_my_vacancies").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load your vacancies.");
        return;
      }
      setRows(data as V[]);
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
              Shortlists to review
            </h1>
            <p className="text-sm text-muted-foreground">
              Review shortlisted candidates and interview invitations for
              vacancies assigned to you.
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
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">
                  Assigned vacancies
                </CardTitle>
              </div>
              <CardDescription>
                {rows.length === 0
                  ? "No vacancies are assigned to you yet."
                  : `${rows.length} ${
                      rows.length === 1 ? "vacancy" : "vacancies"
                    } assigned for hiring manager review.`}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {rows.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  No vacancies are assigned to you yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Vacancy</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Closing date</TableHead>
                        <TableHead className="text-right">
                          Awaiting your decision
                        </TableHead>
                        <TableHead className="text-right">Invited</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((v) => {
                        const href = `/shortlists/vacancy/?id=${v.vacancy_id}`;

                        return (
                          <TableRow
                            key={v.vacancy_id}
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
                              {v.title}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  v.status === "published"
                                    ? "secondary"
                                    : "outline"
                                }
                              >
                                {v.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="tabular-nums text-muted-foreground">
                              {v.closing_date}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {v.awaiting}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {v.invited}
                            </TableCell>
                            <TableCell
                              className="text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Button
                                size="sm"
                                variant="outline"
                                nativeButton={false}
                                render={<Link href={href} />}
                              >
                                Review shortlist
                              </Button>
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
    <RoleGuard allow={["hiring_manager"]}>
      <List />
    </RoleGuard>
  );
}
