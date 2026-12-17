"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import {
  ArrowLeft,
  CheckCircle2,
  FileUp,
  ShieldCheck,
  User,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/AuthProvider";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Notice = { version: string; body: string };
type Job = { id: string; title: string; closing_date: string };

const MAX_BYTES = 5 * 1024 * 1024;
const DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(120),
  email: z
    .string()
    .trim()
    .max(254)
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{5,19}$/, "Enter a valid phone number"),
});

function friendly(m: string) {
  if (m.includes("closed or not available"))
    return "This vacancy has closed or is no longer available.";
  if (m.includes("already applied"))
    return "You have already applied for this vacancy.";
  if (m.includes("notice has changed"))
    return "The consent notice was updated. Please reload the page and try again.";
  if (
    m.includes("Invalid CV file") ||
    m.includes("not uploaded") ||
    m.includes("Unsupported file")
  )
    return "There was a problem with your CV file. Please choose it again.";
  return "Could not submit your application. Please try again.";
}

function ApplyForm() {
  const id = useSearchParams().get("id");
  const { user, profile } = useAuth();
  const [state, setState] = useState<
    "loading" | "ready" | "unavailable" | "done"
  >("loading");
  const [job, setJob] = useState<Job | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [f, setF] = useState({ full_name: "", email: "", phone: "" });
  const [consent, setConsent] = useState<"" | "yes" | "no">("");
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState("");

  useEffect(() => {
    if (!id) {
      setState("unavailable");
      return;
    }
    (async () => {
      const [j, n, a] = await Promise.all([
        supabase.rpc("get_open_vacancy", { p_id: id }),
        supabase.rpc("get_consent_notice"),
        supabase.rpc("has_applied", { p_vacancy_id: id }),
      ]);
      const row = (j.data as Job[] | null)?.[0];
      const nt = (n.data as Notice[] | null)?.[0];
      if (j.error || n.error || !row || !nt) {
        setState("unavailable");
        return;
      }
      setJob(row);
      setNotice(nt);
      setAlreadyApplied(Boolean(a.data));
      setState("ready");
    })();
  }, [id]);

  useEffect(() => {
    const name =
      (profile as { full_name?: string | null } | null)?.full_name ?? "";
    setF((p) => ({
      ...p,
      full_name: p.full_name || name,
      email: p.email || user?.email || "",
    }));
  }, [profile, user]);

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    setFile(null);
    setFileErr("");
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    const ext = lower.endsWith(".pdf")
      ? "pdf"
      : lower.endsWith(".docx")
        ? "docx"
        : "";
    if (!ext) {
      setFileErr("Upload a PDF or DOCX file.");
      return;
    }
    if (picked.size === 0) {
      setFileErr("This file is empty.");
      return;
    }
    if (picked.size > MAX_BYTES) {
      setFileErr("The file is larger than 5 MB.");
      return;
    }
    const head = String.fromCharCode(
      ...new Uint8Array(await picked.slice(0, 5).arrayBuffer()),
    );
    const looksRight =
      ext === "pdf" ? head.startsWith("%PDF-") : head.startsWith("PK");
    if (!looksRight) {
      setFileErr("This file does not look like a real PDF or DOCX.");
      return;
    }
    setFile(picked);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: string[] = [];
    const parsed = schema.safeParse(f);
    if (!parsed.success)
      errs.push(...parsed.error.issues.map((i) => i.message));
    if (!file) errs.push(fileErr || "Attach your CV (PDF or DOCX, up to 5 MB)");
    if (!consent)
      errs.push("Choose whether you consent to AI-assisted screening");
    if (errs.length || !parsed.success || !file || !job || !notice || !user) {
      setErrors(errs);
      return;
    }

    setErrors([]);
    setBusy(true);
    const appId = crypto.randomUUID();
    const ext = file.name.toLowerCase().endsWith(".pdf") ? "pdf" : "docx";
    const path = `${user.id}/${appId}.${ext}`;

    const up = await supabase.storage.from("cvs").upload(path, file, {
      contentType: ext === "pdf" ? "application/pdf" : DOCX,
      upsert: false,
    });
    if (up.error) {
      console.error(up.error);
      setBusy(false);
      setErrors(["Could not upload your CV. Please try again."]);
      return;
    }

    const { error } = await supabase.rpc("apply_to_vacancy", {
      p_application_id: appId,
      p_vacancy_id: job.id,
      p_full_name: parsed.data.full_name,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone,
      p_ai_consent: consent === "yes",
      p_notice_version: notice.version,
      p_cv_path: path,
      p_cv_filename: file.name,
    });
    if (error) {
      setBusy(false);
      console.error(error);
      setErrors([friendly(error.message)]);
      return;
    }
    try {
      await supabase.functions.invoke("validate-cv", {
        body: { application_id: appId },
      });
    } catch {
      /* the check can be re-run later */
    }
    setBusy(false);
    setRef(appId.slice(0, 8));
    setState("done");
  }

  if (state === "loading") {
    return (
      <main className="min-h-screen bg-background p-6 text-foreground md:p-10">
        <div className="mx-auto max-w-3xl">
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading…
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  if (state === "unavailable" || !job || !notice) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">Apply</h1>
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
        <section className="mx-auto max-w-3xl px-6 py-8">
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

  if (state === "done") {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Surge Global · Hiring Copilot
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">
                Application submitted
              </h1>
            </div>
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

        <section className="mx-auto max-w-3xl px-6 py-8">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                <CardTitle className="text-lg font-semibold">
                  Application received
                </CardTitle>
              </div>
              <CardDescription>
                Thank you. Your application for{" "}
                <span className="font-medium text-foreground">{job.title}</span>{" "}
                was received.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Reference:</span>
                <Badge variant="outline" className="font-mono">
                  {ref}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                {consent === "yes"
                  ? "You agreed to AI-assisted screening. Your CV will be anonymised before the AI sees it."
                  : "You chose manual review. An HR team member will read your CV."}
              </p>
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link href="/jobs/" />}
              >
                Back to vacancies
              </Button>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  if (alreadyApplied) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="border-b bg-card/50">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {job.title}
            </h1>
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
        <section className="mx-auto max-w-3xl px-6 py-8">
          <Card>
            <CardContent className="space-y-4 py-8 text-sm">
              <p className="text-muted-foreground">
                You have already applied for this vacancy.
              </p>
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link href="/jobs/" />}
              >
                Back to vacancies
              </Button>
            </CardContent>
          </Card>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Apply: {job.title}
            </h1>
            <p className="text-sm text-muted-foreground tabular-nums">
              Applications close on {job.closing_date}.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={`/jobs/view/?id=${job.id}`} />}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to the vacancy
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 py-8">
        <form onSubmit={submit} noValidate className="space-y-6">
          {/* Candidate Details */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">
                  Your details
                </CardTitle>
              </div>
              <CardDescription>
                Contact information associated with your application.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="apply-name">Full name</Label>
                <Input
                  id="apply-name"
                  value={f.full_name}
                  onChange={(e) => setF({ ...f, full_name: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="apply-email">Email</Label>
                <Input
                  id="apply-email"
                  type="email"
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="apply-phone">Phone</Label>
                <Input
                  id="apply-phone"
                  value={f.phone}
                  onChange={(e) => setF({ ...f, phone: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          {/* CV Upload */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FileUp className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">CV</CardTitle>
              </div>
              <CardDescription>CV (PDF or DOCX, up to 5 MB)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                id="apply-cv"
                type="file"
                accept=".pdf,.docx"
                onChange={pickFile}
                className="cursor-pointer file:mr-3 file:rounded-md file:border file:border-input file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground"
              />
              {fileErr && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {fileErr}
                </p>
              )}
              {file && !fileErr && (
                <p className="text-xs text-muted-foreground">
                  Selected:{" "}
                  <span className="font-medium text-foreground">
                    {file.name}
                  </span>
                </p>
              )}
            </CardContent>
          </Card>

          {/* AI Consent Notice */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base font-semibold">
                    Screening consent
                  </CardTitle>
                </div>
                <Badge variant="outline">
                  Notice version: {notice.version}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-muted/20 p-4">
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {notice.body}
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border/60 bg-background/60 px-3.5 py-2.5 text-sm transition-colors hover:bg-accent/40">
                  <input
                    type="radio"
                    name="consent"
                    checked={consent === "yes"}
                    onChange={() => setConsent("yes")}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Yes, I agree to AI-assisted screening</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border/60 bg-background/60 px-3.5 py-2.5 text-sm transition-colors hover:bg-accent/40">
                  <input
                    type="radio"
                    name="consent"
                    checked={consent === "no"}
                    onChange={() => setConsent("no")}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>No, I prefer manual review only</span>
                </label>
              </div>
            </CardContent>
          </Card>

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

          <div className="flex items-center justify-end gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? "Submitting…" : "Submit application"}
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["candidate"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <ApplyForm />
      </Suspense>
    </RoleGuard>
  );
}
