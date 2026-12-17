"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, CalendarX, Clock, Search, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps, lkToIso } from "@/lib/time";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Interviewer = { id: string; full_name: string; has_calendar: boolean };
type Iv = {
  interview_id: string;
  starts_at: string;
  ends_at: string;
  location: string;
  status: string;
  availability_check: string;
  created_at: string;
  cancel_reason: string | null;
  panel: string[];
};
type Slot = { start: string; end: string };
type Checked = { id: string; name: string; source: "google" | "unchecked" };
type Suggestion = {
  slots: Slot[];
  checked: Checked[];
  all_checked: boolean;
  google_unreachable: boolean;
};

const KNOWN = [
  "already has an interview at that time",
  "already scheduled",
  "at least one hour from now",
  "different interviewers",
  "Only interviewer accounts",
  "Interview invited stage",
  "secure (https)",
  "duration of",
];
const minutes = (a: string, b: string) =>
  Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
const todayLK = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
const slotLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const selectClassName =
  "flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const textareaClassName =
  "flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
  return "The scheduling service is unavailable. You can use the manual option below.";
}

function Where({ text }: { text: string }) {
  return isHttps(text) ? (
    <a
      href={text}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium underline underline-offset-4 hover:text-primary"
    >
      {text}
    </a>
  ) : (
    <span className="font-medium">{text}</span>
  );
}

export default function InterviewScheduler({
  applicationId,
  vacancyTitle,
}: {
  applicationId: string;
  vacancyTitle: string;
}) {
  const [ivs, setIvs] = useState<Iv[] | null>(null);
  const [people, setPeople] = useState<Interviewer[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [mins, setMins] = useState(60);
  const [where, setWhere] = useState("");
  const [checked, setChecked] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [sug, setSug] = useState<Suggestion | null>(null);
  const [finding, setFinding] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.rpc("hr_application_interviews", {
        p_application_id: applicationId,
      }),
      supabase.rpc("hr_list_interviewers"),
    ]);
    setIvs((a.data as Iv[]) ?? []);
    setPeople((b.data as Interviewer[]) ?? []);
  }, [applicationId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    setSug(null);
  }, [sel, mins]);

  const active = ivs?.find((i) => i.status === "scheduled") ?? null;
  const past = (ivs ?? []).filter((i) => i.status !== "scheduled");
  const toggle = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  function problems(needManualTick: boolean): string[] {
    const errs: string[] = [];
    if (sel.length < 1 || sel.length > 5)
      errs.push("Choose between 1 and 5 interviewers.");
    if (!date || !time) errs.push("Choose a date and time.");
    else if (new Date(lkToIso(date, time)).getTime() < Date.now() + 3600_000)
      errs.push("Choose a start time at least one hour from now.");
    const loc = where.trim();
    if (loc.length < 3 || loc.length > 300)
      errs.push("Enter a venue or meeting link (3 to 300 characters).");
    else if (/^[a-z][a-z0-9+.-]*:/i.test(loc) && !isHttps(loc))
      errs.push("Links must start with https://.");
    if (needManualTick && !checked)
      errs.push("Confirm that you have checked everyone's availability.");
    return errs;
  }

  async function findTimes() {
    if (sel.length < 1 || sel.length > 5) {
      setMsg("Choose between 1 and 5 interviewers first.");
      return;
    }
    setMsg("");
    setFinding(true);
    const { data, error } = await supabase.functions.invoke(
      "interview-scheduling",
      {
        body: {
          action: "suggest",
          application_id: applicationId,
          interviewer_ids: sel,
          minutes: mins,
          days: 14,
        },
      },
    );
    setFinding(false);
    if (error) {
      setMsg(await errorText(error));
      return;
    }
    setSug(data as Suggestion);
  }

  function pick(s: Slot) {
    const d = new Date(s.start);
    setDate(d.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }));
    setTime(
      d.toLocaleTimeString("en-GB", {
        timeZone: "Asia/Colombo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    );
  }

  async function bookGoogle() {
    const errs = problems(false);
    if (errs.length) {
      setMsg(errs.join(" "));
      return;
    }
    setMsg("");
    setBusy(true);
    const { error } = await supabase.functions.invoke("interview-scheduling", {
      body: {
        action: "book",
        application_id: applicationId,
        interviewer_ids: sel,
        minutes: mins,
        starts_at: lkToIso(date, time),
        location: where.trim(),
      },
    });
    setBusy(false);
    if (error) {
      setMsg(await errorText(error));
      return;
    }
    setSel([]);
    setDate("");
    setTime("");
    setWhere("");
    setChecked(false);
    setSug(null);
    await load();
  }

  async function scheduleManual(e: React.FormEvent) {
    e.preventDefault();
    const errs = problems(true);
    if (errs.length) {
      setMsg(errs.join(" "));
      return;
    }
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("schedule_interview", {
      p_application_id: applicationId,
      p_interviewer_ids: sel,
      p_starts: lkToIso(date, time),
      p_minutes: mins,
      p_location: where.trim(),
    });
    setBusy(false);
    if (error) {
      console.error(error);
      setMsg(
        KNOWN.some((k) => error.message.includes(k))
          ? error.message
          : "Could not schedule the interview. Please try again.",
      );
      return;
    }
    setSel([]);
    setDate("");
    setTime("");
    setWhere("");
    setChecked(false);
    setSug(null);
    await load();
  }

  async function cancel() {
    if (!cancelId) return;
    if (reason.trim().length < 3) {
      setMsg("Enter a reason for cancelling.");
      return;
    }
    setMsg("");
    setBusy(true);
    const { error } = await supabase.rpc("cancel_interview", {
      p_interview_id: cancelId,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (error) {
      console.error(error);
      setMsg("Could not cancel the interview. Please try again.");
      return;
    }
    setCancelId(null);
    setReason("");
    await load();
  }

  if (!ivs) {
    return (
      <p className="py-4 text-sm text-muted-foreground">
        Loading interview details…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Calendar className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-base font-semibold">Interview</h2>
      </div>

      {active ? (
        <Card className="bg-muted/20">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold">
                Scheduled: {fmtLK(active.starts_at)}
              </CardTitle>
              <Badge variant="secondary">
                {minutes(active.starts_at, active.ends_at)} minutes
              </Badge>
            </div>
            <CardDescription>
              {active.availability_check === "google"
                ? "Availability was checked against Google Calendar."
                : "Availability was confirmed manually by HR."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1">
              <p>
                <span className="text-muted-foreground">Location:</span>{" "}
                <Where text={active.location} />
              </p>
              <p>
                <span className="text-muted-foreground">Panel:</span>{" "}
                <span className="font-medium">{active.panel.join(", ")}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  downloadIcs({
                    id: active.interview_id,
                    title: `Interview: ${vacancyTitle}`,
                    start: active.starts_at,
                    end: active.ends_at,
                    location: active.location,
                    description: `Panel: ${active.panel.join(", ")}`,
                  })
                }
              >
                Add to calendar (.ics)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  setCancelId(active.interview_id);
                  setMsg("");
                }}
              >
                <CalendarX className="mr-1.5 h-3.5 w-3.5" />
                Cancel interview
              </Button>
            </div>

            {cancelId === active.interview_id && (
              <div className="space-y-3 rounded-lg border border-destructive/40 bg-background p-4">
                <Label htmlFor="cancel-reason">
                  Reason for cancelling (required)
                </Label>
                <textarea
                  id="cancel-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  maxLength={500}
                  className={textareaClassName}
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={cancel}
                  >
                    {busy ? "Saving…" : "Confirm cancellation"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setCancelId(null);
                      setReason("");
                    }}
                  >
                    Keep interview
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={scheduleManual} noValidate className="space-y-6">
          <p className="text-xs leading-relaxed text-muted-foreground">
            1) Choose the interviewers and the length. 2) Find times that are
            free for everyone in Google Calendar. 3) Pick a time, add a
            location, and book. The system also blocks double bookings of
            interviewers and the candidate. If an interviewer&apos;s calendar
            cannot be checked, use the manual option at the bottom.
          </p>

          <fieldset className="space-y-2.5 rounded-lg border p-4">
            <legend className="px-1 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Interviewers (1 to 5)
              </span>
            </legend>
            {people.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No interviewer accounts exist yet.
              </p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {people.map((p) => (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-2 text-sm transition-colors hover:bg-accent/40"
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={sel.includes(p.id)}
                      onChange={() => toggle(p.id)}
                      className="h-4 w-4 rounded border-input accent-primary"
                    />
                    <span>{p.full_name}</span>
                  </span>
                  {!p.has_calendar && (
                    <Badge variant="outline" className="text-[11px]">
                      no calendar connected
                    </Badge>
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="interview-duration">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  Duration
                </span>
              </Label>
              <select
                id="interview-duration"
                value={mins}
                onChange={(e) => setMins(Number(e.target.value))}
                className={selectClassName}
              >
                {[30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant="secondary"
              disabled={finding || sel.length === 0}
              onClick={findTimes}
            >
              <Search className="mr-1.5 h-3.5 w-3.5" />
              {finding ? "Checking calendars…" : "Find available times"}
            </Button>
          </div>

          {sug && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
              <div className="flex flex-wrap gap-2 text-xs">
                {sug.checked.map((c) => (
                  <Badge
                    key={c.id}
                    variant={c.source === "google" ? "secondary" : "outline"}
                  >
                    {c.name}:{" "}
                    {c.source === "google"
                      ? "checked in Google Calendar"
                      : "not checked"}
                  </Badge>
                ))}
              </div>

              {sug.google_unreachable && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  Google Calendar could not be reached right now.
                </p>
              )}

              {!sug.all_checked && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  Some interviewers could not be checked in Google Calendar, so
                  these times are only checked against bookings made in this
                  system. Booking with the Google check is not possible for
                  them. Use the manual option.
                </p>
              )}

              {sug.slots.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No common free times were found in the next two weeks.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Free times (Mon–Fri, 09:00–17:00 Sri Lanka time). Click one
                    to use it:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {sug.slots.map((s) => (
                      <Button
                        type="button"
                        key={s.start}
                        size="sm"
                        variant="outline"
                        onClick={() => pick(s)}
                      >
                        {slotLabel(s.start)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="interview-date">Date</Label>
              <Input
                id="interview-date"
                type="date"
                min={todayLK()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="interview-time">Start time</Label>
              <Input
                id="interview-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="interview-where">Venue or meeting link</Label>
              <Input
                id="interview-where"
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                maxLength={300}
                placeholder="https://meet.google.com/... or Meeting Room B"
              />
              <p className="text-xs text-muted-foreground">
                Times are in Sri Lanka time.
              </p>
            </div>
          </div>

          <div>
            <Button type="button" disabled={busy} onClick={bookGoogle}>
              {busy ? "Booking…" : "Book (checked with Google Calendar)"}
            </Button>
          </div>

          <div className="space-y-3 border-t pt-4">
            <p className="text-xs text-muted-foreground">
              Manual option, only if Google cannot check someone&apos;s
              calendar:
            </p>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span>
                I have checked that the interviewers and the candidate are
                available at this time
              </span>
            </label>
            <Button type="submit" variant="outline" disabled={busy}>
              {busy ? "Scheduling…" : "Schedule with manual check"}
            </Button>
          </div>
        </form>
      )}

      {msg && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {msg}
        </p>
      )}

      {past.length > 0 && (
        <div className="space-y-3 border-t pt-5">
          <h3 className="text-sm font-semibold">Earlier interviews</h3>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Was scheduled for</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {past.map((i) => (
                  <TableRow key={i.interview_id}>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {fmtLK(i.starts_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{i.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {i.cancel_reason ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
