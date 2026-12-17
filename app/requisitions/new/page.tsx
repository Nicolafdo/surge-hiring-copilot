"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import SkillsInput from "@/lib/components/SkillInput";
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

const today = new Date().toISOString().slice(0, 10);

const schema = z.object({
  role_title: z.string().trim().min(2, "Role title is required").max(120),
  role_level: z.string().min(1, "Choose a role level"),
  employment_type: z.string().min(1, "Choose an employment type"),
  work_arrangement: z.string().min(1, "Choose a work arrangement"),
  department: z.string().trim().min(2, "Department is required").max(80),
  min_experience_years: z
    .number()
    .int()
    .min(0, "Experience cannot be negative")
    .max(40, "Experience cannot exceed 40 years"),
  contract_months: z
    .number()
    .int()
    .min(1, "Duration must be between 1 and 60 months")
    .max(60, "Duration must be between 1 and 60 months")
    .nullable(),
  skills: z
    .array(z.string().trim().min(1).max(40))
    .min(1, "Add at least one skill")
    .max(20),
  headcount: z
    .number()
    .int()
    .min(1, "Headcount must be at least 1")
    .max(50, "Headcount cannot exceed 50"),
  needed_by: z
    .string()
    .min(1, "Choose a start date")
    .refine((d) => d >= today, "Start date cannot be in the past"),
  project_need: z.string().trim().max(1000),
});

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const textareaClassName =
  "flex min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function RequisitionForm() {
  const [f, setF] = useState({
    role_title: "",
    role_level: "",
    employment_type: "",
    work_arrangement: "",
    department: "",
    min_experience_years: "0",
    contract_months: "",
    headcount: "1",
    needed_by: "",
    project_need: "",
  });
  const [skills, setSkills] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);

  const set =
    (k: keyof typeof f) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setF({ ...f, [k]: e.target.value });

  const needsDuration =
    f.employment_type === "contract" || f.employment_type === "internship";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({
      ...f,
      skills,
      headcount: Number(f.headcount),
      min_experience_years: Number(f.min_experience_years),
      contract_months: needsDuration ? Number(f.contract_months) : null,
    });
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    setErrors([]);
    setBusy(true);
    const { data, error } = await supabase
      .from("requisitions")
      .insert({
        ...parsed.data,
        project_need: parsed.data.project_need || null,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error) {
      console.error(error);
      setErrors(["Could not submit the requisition. Please try again."]);
      return;
    }
    setDoneId(data.id);
  }

  if (doneId) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Surge Global · Hiring Copilot
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">
                Requisition submitted
              </h1>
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

        <section className="mx-auto max-w-4xl px-6 py-8">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Sent to HR
              </CardTitle>
              <CardDescription>
                HR will review your requisition and create the corresponding
                vacancy.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Reference code:{" "}
                <span className="font-mono font-medium text-foreground">
                  {doneId.slice(0, 8)}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  nativeButton={false}
                  render={<Link href="/requisitions/" />}
                >
                  View my requisitions
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setDoneId(null);
                    setF({
                      role_title: "",
                      role_level: "",
                      employment_type: "",
                      work_arrangement: "",
                      department: "",
                      min_experience_years: "0",
                      contract_months: "",
                      headcount: "1",
                      needed_by: "",
                      project_need: "",
                    });
                    setSkills([]);
                    setErrors([]);
                  }}
                >
                  Create another
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
    );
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
              New staffing requisition
            </h1>
            <p className="text-sm text-muted-foreground">
              Submit role details so HR can open and publish a vacancy.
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

      <section className="mx-auto max-w-4xl px-6 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Requisition details
            </CardTitle>
            <CardDescription>
              Required fields are validated before submitting to HR.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="role_title">Role title</Label>
                  <Input
                    id="role_title"
                    value={f.role_title}
                    onChange={set("role_title")}
                    placeholder="e.g., Senior Full-Stack Engineer"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="role_level">Level</Label>
                  <select
                    id="role_level"
                    value={f.role_level}
                    onChange={set("role_level")}
                    className={selectClassName}
                  >
                    <option value="">Select…</option>
                    <option value="junior">Junior</option>
                    <option value="mid">Mid</option>
                    <option value="senior">Senior</option>
                    <option value="lead">Lead</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="employment_type">Employment type</Label>
                  <select
                    id="employment_type"
                    value={f.employment_type}
                    onChange={set("employment_type")}
                    className={selectClassName}
                  >
                    <option value="">Select…</option>
                    <option value="full_time">Full-time</option>
                    <option value="part_time">Part-time</option>
                    <option value="contract">Contract</option>
                    <option value="internship">Internship</option>
                  </select>
                </div>

                {needsDuration && (
                  <div className="space-y-2">
                    <Label htmlFor="contract_months">Duration (months)</Label>
                    <Input
                      id="contract_months"
                      type="number"
                      min={1}
                      max={60}
                      value={f.contract_months}
                      onChange={set("contract_months")}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="work_arrangement">Work arrangement</Label>
                  <select
                    id="work_arrangement"
                    value={f.work_arrangement}
                    onChange={set("work_arrangement")}
                    className={selectClassName}
                  >
                    <option value="">Select…</option>
                    <option value="on_site">On-site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="department">Department</Label>
                  <Input
                    id="department"
                    value={f.department}
                    onChange={set("department")}
                    placeholder="e.g., Engineering"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="min_experience_years">
                    Minimum experience (years)
                  </Label>
                  <Input
                    id="min_experience_years"
                    type="number"
                    min={0}
                    max={40}
                    value={f.min_experience_years}
                    onChange={set("min_experience_years")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="headcount">Headcount</Label>
                  <Input
                    id="headcount"
                    type="number"
                    min={1}
                    max={50}
                    value={f.headcount}
                    onChange={set("headcount")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="needed_by">Needed by</Label>
                  <Input
                    id="needed_by"
                    type="date"
                    min={today}
                    value={f.needed_by}
                    onChange={set("needed_by")}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Skills</Label>
                <SkillsInput value={skills} onChange={setSkills} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="project_need">Project need (optional)</Label>
                <textarea
                  id="project_need"
                  value={f.project_need}
                  onChange={set("project_need")}
                  className={textareaClassName}
                  placeholder="Context on deliverables, team goals, or urgency..."
                />
              </div>

              {errors.length > 0 && (
                <ul
                  role="alert"
                  className="list-disc space-y-1 rounded-lg border border-destructive/50 bg-destructive/10 px-6 py-3 text-sm text-destructive"
                >
                  {errors.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button type="submit" disabled={busy}>
                  {busy ? "Submitting…" : "Submit to HR"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["pm"]}>
      <RequisitionForm />
    </RoleGuard>
  );
}
