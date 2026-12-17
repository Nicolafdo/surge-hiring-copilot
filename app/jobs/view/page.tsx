"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  MapPin,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import JobFacts, { type Facts } from "@/lib/components/JobFacts";
import { useAuth } from "@/lib/auth/AuthProvider";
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
  job_description: string;
  required_skills: string[];
  location: string;
  closing_date: string;
  nice_to_have_skills: string[];
};

function JobView() {
  const { profile } = useAuth();
  const id = useSearchParams().get("id");
  const [job, setJob] = useState<Job | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    if (!id) {
      setState("missing");
      return;
    }
    supabase.rpc("get_open_vacancy", { p_id: id }).then(({ data, error }) => {
      const row = (data as Job[] | null)?.[0];
      if (error || !row) {
        setState("missing");
        return;
      }
      setJob(row);
      setState("ok");
    });
  }, [id]);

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

  if (state === "missing" || !job) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">Vacancy</h1>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/jobs/" />}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to vacancies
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

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {job.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="h-4 w-4" />
                Closes {job.closing_date}
              </span>
            </div>
            <div className="pt-1">
              <JobFacts v={job} />
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/jobs/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            All vacancies
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {/* About the Role */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base font-semibold">
                About the role
              </CardTitle>
            </div>
            <CardDescription>
              Role overview, responsibilities, and expectations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {job.job_description}
            </p>
          </CardContent>
        </Card>

        {/* Skills */}
        <section className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">
                  Must-Have skills
                </CardTitle>
              </div>
              <CardDescription>
                Core skills required for this position.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {job.required_skills.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No must-have skills listed.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {job.required_skills.map((s) => (
                    <Badge key={s} variant="secondary">
                      {s}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Nice-to-have skills
              </CardTitle>
              <CardDescription>
                Additional skills that strengthen an application.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {job.nice_to_have_skills.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No nice-to-have skills listed.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {job.nice_to_have_skills.map((s) => (
                    <Badge key={s} variant="outline">
                      {s}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Apply */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Apply</CardTitle>
            <CardDescription className="tabular-nums">
              Applications are open until {job.closing_date}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profile?.role === "candidate" ? (
              <Button
                nativeButton={false}
                render={<Link href={`/jobs/apply/?id=${job.id}`} />}
              >
                Apply for this vacancy
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Sign in with a candidate account to submit an application.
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
    <RoleGuard allow={["candidate", "hr"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <JobView />
      </Suspense>
    </RoleGuard>
  );
}
