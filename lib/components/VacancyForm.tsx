"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import SkillsInput from "@/lib/components/SkillInput";
import { Badge } from "@/components/ui/badge";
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

export type VacancyValues = {
  title: string;
  job_description: string;
  skills: string[];
  nice_to_have: string[];
  location: string;
  closing_date: string;
  role_level: string;
  headcount: number;
  employment_type: string;
  work_arrangement: string;
  department: string;
  min_experience_years: number;
  contract_months: number | null;
};

const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const schema = z
  .object({
    title: z.string().trim().min(2, "Job title is required").max(120),
    job_description: z
      .string()
      .trim()
      .min(20, "Job description must be at least 20 characters")
      .max(8000, "Job description is too long"),
    skills: z
      .array(z.string().trim().min(1).max(40))
      .min(1, "Add at least one must-have skill")
      .max(20),
    nice_to_have: z.array(z.string().trim().min(1).max(40)).max(20),
    location: z.string().trim().min(2, "Location is required").max(120),
    closing_date: z
      .string()
      .min(1, "Choose a closing date")
      .refine((d) => d >= tomorrow, "Closing date must be in the future"),
    role_level: z.string().min(1, "Choose a level"),
    headcount: z
      .number()
      .int()
      .min(1, "Openings must be at least 1")
      .max(50, "Openings cannot exceed 50"),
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
  })
  .refine(
    (d) => !d.nice_to_have.some((n) => d.skills.some((s) => same(s, n))),
    {
      message: "A skill cannot be both must-have and nice-to-have",
      path: ["nice_to_have"],
    },
  );

type Suggestion = { must_have: string[]; nice_to_have: string[]; mode: string };

function mergeInto(base: string[], add: string[], max = 20) {
  const out = [...base];
  for (const s of add)
    if (out.length < max && !out.some((x) => same(x, s))) out.push(s);
  return out;
}

async function errorText(error: unknown): Promise<string> {
  try {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      const body = await res.json();
      if (body?.error) return String(body.error);
    }
  } catch {
    /* fall through */
  }
  return "The AI service is unavailable. You can type the requirements manually.";
}

const selectClassName =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const textareaClassName =
  "flex min-h-40 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function VacancyForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: VacancyValues;
  submitLabel: string;
  onSubmit: (v: VacancyValues) => Promise<string | null>;
}) {
  const [v, setV] = useState({
    title: initial.title,
    job_description: initial.job_description,
    location: initial.location,
    closing_date: initial.closing_date,
    role_level: initial.role_level,
    employment_type: initial.employment_type,
    work_arrangement: initial.work_arrangement,
    department: initial.department,
    headcount: String(initial.headcount),
    min_experience_years: String(initial.min_experience_years),
    contract_months: initial.contract_months
      ? String(initial.contract_months)
      : "",
  });
  const [skills, setSkills] = useState<string[]>(initial.skills);
  const [nice, setNice] = useState<string[]>(initial.nice_to_have);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const [cool, setCool] = useState(false);

  const set =
    (k: keyof typeof v) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setV({ ...v, [k]: e.target.value });

  const needsDuration =
    v.employment_type === "contract" || v.employment_type === "internship";
  const canSuggest = v.job_description.trim().length >= 20 && !aiBusy && !cool;

  async function suggest() {
    setAiMsg("");
    setSuggestion(null);
    setAiBusy(true);
    const { data, error } = await supabase.functions.invoke(
      "suggest-requirements",
      {
        body: { title: v.title, job_description: v.job_description },
      },
    );
    setAiBusy(false);
    setCool(true);
    setTimeout(() => setCool(false), 8000);
    if (error) {
      setAiMsg(await errorText(error));
      return;
    }
    setSuggestion(data as Suggestion);
  }

  function useReplace() {
    if (!suggestion) return;
    if (
      (skills.length || nice.length) &&
      !window.confirm(
        "Replace your current must-have and nice-to-have lists with the suggestion?",
      )
    )
      return;
    setSkills(suggestion.must_have);
    setNice(
      suggestion.nice_to_have.filter(
        (n) => !suggestion.must_have.some((m) => same(m, n)),
      ),
    );
    setSuggestion(null);
  }

  function useMerge() {
    if (!suggestion) return;
    const must = mergeInto(skills, suggestion.must_have);
    setSkills(must);
    setNice(
      mergeInto(nice, suggestion.nice_to_have).filter(
        (n) => !must.some((m) => same(m, n)),
      ),
    );
    setSuggestion(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({
      ...v,
      skills,
      nice_to_have: nice,
      headcount: Number(v.headcount),
      min_experience_years: Number(v.min_experience_years),
      contract_months: needsDuration ? Number(v.contract_months) : null,
    });
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }
    setErrors([]);
    setBusy(true);
    const msg = await onSubmit(parsed.data);
    setBusy(false);
    if (msg) setErrors([msg]);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Role overview &amp; description
          </CardTitle>
          <CardDescription>
            Write a clear description first so you can optionally generate skill
            suggestions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="vacancy-title">Job title</Label>
            <Input
              id="vacancy-title"
              value={v.title}
              onChange={set("title")}
              placeholder="e.g., Senior Full-Stack Engineer"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="vacancy-description">Job description</Label>
            <textarea
              id="vacancy-description"
              rows={8}
              value={v.job_description}
              onChange={set("job_description")}
              className={textareaClassName}
              placeholder="Describe responsibilities, team context, and requirements (at least 20 characters)..."
            />
          </div>

          <div className="space-y-3 rounded-lg border border-border/80 bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={suggest}
                disabled={!canSuggest}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {aiBusy ? "Analysing…" : "Suggest requirements with AI"}
              </Button>
              {cool && (
                <span className="text-xs text-muted-foreground">
                  Cooldown active (8s)
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              The job description text is sent to an AI service, so don&apos;t
              include personal data. The AI only suggests. You review and edit
              everything below before saving.
              {v.job_description.trim().length < 20 &&
                " Write at least 20 characters of the description first."}
            </p>

            {aiMsg && (
              <p
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {aiMsg}
              </p>
            )}

            {suggestion && (
              <div className="space-y-3 rounded-md border bg-card p-3.5">
                <p className="text-xs font-medium">
                  AI suggestion – review before using
                  {suggestion.mode === "mock" && (
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      (test mode: keyword matching, not the real AI)
                    </span>
                  )}
                </p>

                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Must-have:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestion.must_have.map((s) => (
                      <Badge key={s} variant="secondary">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Nice-to-have:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestion.nice_to_have.length === 0 ? (
                      <span className="text-xs text-muted-foreground">
                        None suggested
                      </span>
                    ) : (
                      suggestion.nice_to_have.map((s) => (
                        <Badge key={s} variant="outline">
                          {s}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button type="button" size="sm" onClick={useReplace}>
                    Replace my lists
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={useMerge}
                  >
                    Add to my lists
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSuggestion(null)}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Required &amp; preferred skills
          </CardTitle>
          <CardDescription>
            Define core skills candidates must have and optional bonus skills.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Must-have skills</Label>
            <SkillsInput value={skills} onChange={setSkills} />
          </div>

          <div className="space-y-2">
            <Label>Nice-to-have skills (optional)</Label>
            <SkillsInput value={nice} onChange={setNice} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Role terms &amp; schedule
          </CardTitle>
          <CardDescription>
            Set seniority, work setup, openings, location, and closing date.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vacancy-level">Level</Label>
              <select
                id="vacancy-level"
                value={v.role_level}
                onChange={set("role_level")}
                className={selectClassName}
              >
                <option value="">Select…</option>
                <option value="junior">Junior</option>
                <option value="mid">Mid-level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="vacancy-employment">Employment type</Label>
              <select
                id="vacancy-employment"
                value={v.employment_type}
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
                <Label htmlFor="vacancy-duration">Duration (months)</Label>
                <Input
                  id="vacancy-duration"
                  type="number"
                  min={1}
                  max={60}
                  value={v.contract_months}
                  onChange={set("contract_months")}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="vacancy-arrangement">Work arrangement</Label>
              <select
                id="vacancy-arrangement"
                value={v.work_arrangement}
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
              <Label htmlFor="vacancy-department">Department</Label>
              <Input
                id="vacancy-department"
                value={v.department}
                onChange={set("department")}
                placeholder="e.g., Engineering"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vacancy-headcount">Openings</Label>
              <Input
                id="vacancy-headcount"
                type="number"
                min={1}
                max={50}
                value={v.headcount}
                onChange={set("headcount")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vacancy-experience">
                Minimum experience (years)
              </Label>
              <Input
                id="vacancy-experience"
                type="number"
                min={0}
                max={40}
                value={v.min_experience_years}
                onChange={set("min_experience_years")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vacancy-closing">Closing date</Label>
              <Input
                id="vacancy-closing"
                type="date"
                min={tomorrow}
                value={v.closing_date}
                onChange={set("closing_date")}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vacancy-location">
                Location (for remote roles, the country or region)
              </Label>
              <Input
                id="vacancy-location"
                value={v.location}
                onChange={set("location")}
                placeholder="e.g., Colombo or Remote (Sri Lanka)"
              />
            </div>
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

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : submitLabel}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
