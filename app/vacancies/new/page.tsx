"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import VacancyForm, { type VacancyValues } from "@/lib/components/VacancyForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Req = {
  id: string;
  role_title: string;
  skills: string[];
  status: string;
  role_level: string;
  headcount: number;
  employment_type: string;
  work_arrangement: string;
  department: string;
  min_experience_years: number;
  contract_months: number | null;
};

function NewVacancy() {
  const router = useRouter();
  const reqId = useSearchParams().get("requisition");
  const [req, setReq] = useState<Req | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!reqId) {
      setErr("No requisition selected.");
      return;
    }
    supabase
      .from("requisitions")
      .select(
        "id, role_title, skills, status, role_level, headcount, employment_type, work_arrangement, department, min_experience_years, contract_months",
      )
      .eq("id", reqId)
      .single()
      .then(({ data, error }) => {
        if (error || !data || data.status !== "submitted") {
          setErr("This requisition is not available for a vacancy.");
          return;
        }
        setReq(data as Req);
      });
  }, [reqId]);

  if (err) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Surge Global · Hiring Copilot
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">
                Create vacancy
              </h1>
            </div>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/vacancies/" />}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to vacancies
            </Button>
          </div>
        </header>

        <section className="mx-auto max-w-4xl px-6 py-8">
          <Card>
            <CardContent className="space-y-4 py-8">
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {err}
              </p>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/vacancies/" />}
              >
                Back
              </Button>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  if (!req) {
    return (
      <main className="min-h-screen bg-background text-foreground p-6 md:p-10">
        <div className="mx-auto max-w-4xl">
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  async function create(v: VacancyValues) {
    const { error } = await supabase.rpc("create_vacancy", {
      p_requisition_id: req!.id,
      p_title: v.title,
      p_job_description: v.job_description,
      p_skills: v.skills,
      p_nice_to_have: v.nice_to_have,
      p_location: v.location,
      p_closing_date: v.closing_date,
      p_role_level: v.role_level,
      p_headcount: v.headcount,
      p_employment_type: v.employment_type,
      p_work_arrangement: v.work_arrangement,
      p_department: v.department,
      p_min_experience_years: v.min_experience_years,
      p_contract_months: v.contract_months,
    });
    if (error) {
      console.error(error);
      return error.message.includes("already exists") ||
        error.message.includes("no vacancy yet")
        ? "A vacancy already exists for this requisition."
        : "Could not create the vacancy. Please try again.";
    }
    router.replace("/vacancies/");
    return null;
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Create vacancy
            </h1>
            <p className="text-sm text-muted-foreground">
              Details are prefilled from the PM&apos;s requisition and you can
              change any of them.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/vacancies/" />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to vacancies
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-8">
        <VacancyForm
          initial={{
            title: req.role_title,
            job_description: "",
            skills: req.skills,
            nice_to_have: [],
            location: "",
            closing_date: "",
            role_level: req.role_level,
            headcount: req.headcount,
            employment_type: req.employment_type,
            work_arrangement: req.work_arrangement,
            department: req.department,
            min_experience_years: req.min_experience_years,
            contract_months: req.contract_months,
          }}
          submitLabel="Save draft vacancy"
          onSubmit={create}
        />
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <NewVacancy />
      </Suspense>
    </RoleGuard>
  );
}
