"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CalendarPlus,
  MapPin,
  User,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps } from "@/lib/time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Row = {
  interview_id: string;
  starts_at: string;
  ends_at: string;
  location: string;
  candidate_name: string;
  vacancy_title: string;
  panel: string[];
};

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("my_interviews").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load your interviews.");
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
              My interviews
            </h1>
            <p className="text-sm text-muted-foreground">
              Upcoming candidate interviews assigned to your panel.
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

      <section className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {err && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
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

        {rows && rows.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              You have no upcoming interviews.
            </CardContent>
          </Card>
        )}

        {rows && rows.length > 0 && (
          <div className="space-y-4">
            {rows.map((r) => (
              <Card key={r.interview_id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-lg font-semibold">
                          {r.vacancy_title}
                        </CardTitle>
                      </div>
                      <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{fmtLK(r.starts_at)}</span>
                      </CardDescription>
                    </div>

                    <Badge variant="secondary">Scheduled</Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span>Candidate:</span>
                      <span className="font-medium text-foreground">
                        {r.candidate_name}
                      </span>
                    </p>

                    <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>Location:</span>
                      {isHttps(r.location) ? (
                        <a
                          href={r.location}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                        >
                          {r.location}
                        </a>
                      ) : (
                        <span className="font-medium text-foreground">
                          {r.location}
                        </span>
                      )}
                    </p>

                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      <span>Panel:</span>
                      <span className="font-medium text-foreground">
                        {r.panel.join(", ")}
                      </span>
                    </p>
                  </div>

                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadIcs({
                          id: r.interview_id,
                          title: `Interview: ${r.vacancy_title}`,
                          start: r.starts_at,
                          end: r.ends_at,
                          location: r.location,
                          description: `Candidate: ${r.candidate_name}. Panel: ${r.panel.join(", ")}`,
                        })
                      }
                    >
                      <CalendarPlus className="mr-1.5 h-3.5 w-3.5" />
                      Add to calendar (.ics)
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["interviewer"]}>
      <List />
    </RoleGuard>
  );
}
