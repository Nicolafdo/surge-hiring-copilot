"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  MapPin,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import JobFacts, { type Facts } from "@/lib/components/JobFacts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Job = Facts & {
  id: string;
  title: string;
  location: string;
  closing_date: string;
};

function Jobs() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("list_open_vacancies").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load vacancies.");
        return;
      }
      setJobs(data as Job[]);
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
              Open vacancies
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse active roles and open a vacancy to view full requirements
              and apply.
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

        {!jobs && !err && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        )}

        {jobs && jobs.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              There are no open vacancies right now.
            </CardContent>
          </Card>
        )}

        {jobs && jobs.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active roles
              </p>
              <Badge variant="outline">
                {jobs.length} {jobs.length === 1 ? "opening" : "openings"}
              </Badge>
            </div>

            <div className="grid gap-4">
              {jobs.map((j) => {
                const href = `/jobs/view/?id=${j.id}`;

                return (
                  <Card
                    key={j.id}
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(href)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        router.push(href);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/20"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Briefcase className="h-4 w-4 text-muted-foreground" />
                            <CardTitle className="text-lg font-semibold">
                              {j.title}
                            </CardTitle>
                          </div>
                          <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {j.location}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar className="h-3.5 w-3.5" />
                              Closes {j.closing_date}
                            </span>
                          </CardDescription>
                        </div>

                        <div onClick={(e) => e.stopPropagation()}>
                          <Button
                            size="sm"
                            variant="outline"
                            nativeButton={false}
                            render={<Link href={href} />}
                          >
                            View details
                            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-0">
                      <JobFacts v={j} />
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["candidate", "hr"]}>
      <Jobs />
    </RoleGuard>
  );
}
