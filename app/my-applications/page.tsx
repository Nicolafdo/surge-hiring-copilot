"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  MapPin,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps } from "@/lib/time";
import { CANDIDATE_STAGE } from "@/lib/labels";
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
  application_id: string;
  vacancy_title: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  ai_data_exists: boolean;
  interview_starts: string | null;
  interview_ends: string | null;
  interview_location: string | null;
  interview_panel: string[] | null;
};

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("candidate_my_applications");
    if (error) {
      console.error(error);
      setErr("Could not load your applications.");
      return;
    }
    setRows(data as Row[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function withdraw(r: Row) {
    if (
      !window.confirm(
        "Withdraw your consent to AI-assisted screening? Any AI analysis of your CV will be deleted and " +
          "HR will review your application manually. This cannot be undone.",
      )
    )
      return;
    setMsg("");
    setBusyId(r.application_id);
    const { error } = await supabase.rpc("withdraw_ai_consent", {
      p_application_id: r.application_id,
    });
    setBusyId(null);
    if (error) {
      console.error(error);
      setMsg("Could not withdraw your consent. Please try again.");
      return;
    }
    setMsg(
      "Your consent was withdrawn. HR will review your application manually.",
    );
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
            <h1 className="text-2xl font-semibold tracking-tight">
              My applications
            </h1>
            <p className="text-sm text-muted-foreground">
              Track your application stages, interview schedules, and AI
              screening consent preferences.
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
              render={<Link href="/jobs/" />}
            >
              Browse open vacancies
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </div>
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

        {msg && (
          <div
            role="status"
            className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
          >
            {msg}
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
            <CardContent className="space-y-4 py-10 text-center text-sm">
              <p className="text-muted-foreground">
                You have not applied for any vacancies yet.
              </p>
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/jobs/" />}
              >
                Browse open vacancies
              </Button>
            </CardContent>
          </Card>
        )}

        {rows && rows.length > 0 && (
          <div className="space-y-4">
            {rows.map((r) => (
              <Card key={r.application_id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-muted-foreground" />
                        <CardTitle className="text-lg font-semibold">
                          {r.vacancy_title}
                        </CardTitle>
                      </div>
                      <CardDescription className="tabular-nums">
                        Applied on{" "}
                        {new Date(r.applied_at).toLocaleDateString("en-GB", {
                          timeZone: "Asia/Colombo",
                        })}
                      </CardDescription>
                    </div>

                    <Badge variant="secondary">
                      {CANDIDATE_STAGE[r.status] ?? r.status}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  {r.interview_starts &&
                    r.interview_ends &&
                    r.interview_location && (
                      <div className="space-y-2.5 rounded-lg border bg-muted/20 p-4">
                        <div className="flex items-center gap-2 font-medium">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          <span>
                            Your interview: {fmtLK(r.interview_starts)}
                          </span>
                        </div>

                        <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span>Location:</span>
                          {isHttps(r.interview_location) ? (
                            <a
                              href={r.interview_location}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                            >
                              {r.interview_location}
                            </a>
                          ) : (
                            <span className="font-medium text-foreground">
                              {r.interview_location}
                            </span>
                          )}
                        </p>

                        {r.interview_panel && r.interview_panel.length > 0 && (
                          <p className="flex items-center gap-1.5 text-muted-foreground">
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span>Interviewers:</span>
                            <span className="font-medium text-foreground">
                              {r.interview_panel.join(", ")}
                            </span>
                          </p>
                        )}

                        <div className="pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              downloadIcs({
                                id: r.application_id,
                                title: `Interview: ${r.vacancy_title}`,
                                start: r.interview_starts!,
                                end: r.interview_ends!,
                                location: r.interview_location!,
                              })
                            }
                          >
                            Add to calendar (.ics)
                          </Button>
                        </div>
                      </div>
                    )}

                  {r.status === "interview_invited" && !r.interview_starts && (
                    <p className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                      You have been invited to interview. The time will appear
                      here once it is confirmed.
                    </p>
                  )}

                  <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        AI-assisted screening:{" "}
                        <span className="font-medium text-foreground">
                          {r.ai_consent === true
                            ? "you agreed"
                            : "you chose manual review only"}
                        </span>
                      </span>
                    </div>

                    {r.ai_consent === true && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === r.application_id}
                        onClick={() => withdraw(r)}
                      >
                        <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
                        Withdraw my AI consent
                      </Button>
                    )}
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
    <RoleGuard allow={["candidate"]}>
      <List />
    </RoleGuard>
  );
}
