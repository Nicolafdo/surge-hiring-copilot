"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileEdit } from "lucide-react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import VacancyForm, { type VacancyValues } from "@/lib/components/VacancyForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Vac = {
  id: string;
  title: string;
  job_description: string;
  required_skills: string[];
  location: string;
  closing_date: string;
  status: string;
  role_level: string;
  headcount: number;
  employment_type: string;
  work_arrangement: string;
  department: string;
  min_experience_years: number;
  contract_months: number | null;
  nice_to_have_skills: string[];
};

function EditVacancy() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [vac, setVac] = useState<Vac | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!id) {
      setErr("No vacancy selected.");
      return;
    }
    supabase
      .from("vacancies")
      .select(
        "id, title, job_description, required_skills, location, closing_date, status, role_level, headcount, employment_type, nice_to_have_skills, work_arrangement, department, min_experience_years, contract_months",
      )
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          setErr("Vacancy not found.");
          return;
        }
        if (data.status !== "draft") {
          setErr("Only draft vacancies can be edited.");
          return;
        }
        setVac(data as Vac);
      });
  }, [id]);

  if (err) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">
              Edit vacancy
            </h1>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/vacancies/" />}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
          </div>
        </header>
        <section className="mx-auto max-w-5xl px-6 py-8">
          <Card>
            <CardContent className="py-8">
              <p
                role="alert"
                className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {err}
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  if (!vac) {
    return (
      <main className="min-h-screen bg-background p-6 text-foreground md:p-10">
        <div className="mx-auto max-w-5xl">
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  async function save(v: VacancyValues) {
    const { error } = await supabase.rpc("update_vacancy", {
      p_id: vac!.id,
      p_title: v.title,
      p_job_description: v.job_description,
      p_skills: v.skills,
      p_location: v.location,
      p_closing_date: v.closing_date,
      p_role_level: v.role_level,
      p_headcount: v.headcount,
      p_employment_type: v.employment_type,
      p_work_arrangement: v.work_arrangement,
      p_department: v.department,
      p_min_experience_years: v.min_experience_years,
      p_contract_months: v.contract_months,
      p_nice_to_have: v.nice_to_have,
    });
    if (error) {
      console.error(error);
      return error.message.includes("already has applications")
        ? "This vacancy already has applications and can no longer be edited."
        : "Could not save the changes. Please try again.";
    }
    router.replace("/vacancies/");
    return null;
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <FileEdit className="h-5 w-5 text-muted-foreground" />
              <h1 className="text-2xl font-semibold tracking-tight">
                Edit vacancy
              </h1>
              <Badge variant="outline">{vac.status}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Update draft details, skills, and role metadata before publishing.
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

      <section className="mx-auto max-w-5xl px-6 py-8">
        <VacancyForm
          initial={{
            title: vac.title,
            job_description: vac.job_description,
            skills: vac.required_skills,
            location: vac.location,
            closing_date: vac.closing_date,
            role_level: vac.role_level,
            headcount: vac.headcount,
            employment_type: vac.employment_type,
            work_arrangement: vac.work_arrangement,
            department: vac.department,
            min_experience_years: vac.min_experience_years,
            contract_months: vac.contract_months,
            nice_to_have: vac.nice_to_have_skills,
          }}
          submitLabel="Save changes"
          onSubmit={save}
        />
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <EditVacancy />
      </Suspense>
    </RoleGuard>
  );
}
