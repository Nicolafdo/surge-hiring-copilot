"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps, lkToIso } from "@/lib/time";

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

function Where({ text }: { text: string }) {
  return isHttps(text) ? (
    <a href={text} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  ) : (
    <>{text}</>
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

  const active = ivs?.find((i) => i.status === "scheduled") ?? null;
  const past = (ivs ?? []).filter((i) => i.status !== "scheduled");

  const toggle = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function schedule(e: React.FormEvent) {
    e.preventDefault();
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
    if (!checked)
      errs.push("Confirm that you have checked everyone's availability.");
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
      p_location: loc,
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

  if (!ivs) return <p>Loading interview details…</p>;

  return (
    <section className="my-6 border p-4">
      <h2>Interview</h2>

      {active ? (
        <div>
          <p>
            <strong>Scheduled: {fmtLK(active.starts_at)}</strong> (
            {minutes(active.starts_at, active.ends_at)} minutes)
          </p>
          <p>
            Location: <Where text={active.location} />
          </p>
          <p>Panel: {active.panel.join(", ")}</p>
          <p>
            <small>
              {active.availability_check === "google"
                ? "Availability was checked against Google Calendar."
                : "Availability was confirmed manually by HR."}
            </small>
          </p>
          <p>
            <button
              type="button"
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
            </button>{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setCancelId(active.interview_id);
                setMsg("");
              }}
            >
              Cancel interview
            </button>
          </p>
          {cancelId === active.interview_id && (
            <div className="my-2 border p-3">
              <p>Reason for cancelling (required)</p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={500}
              />
              <p>
                <button type="button" disabled={busy} onClick={cancel}>
                  {busy ? "Saving…" : "Confirm cancellation"}
                </button>{" "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCancelId(null);
                    setReason("");
                  }}
                >
                  Keep interview
                </button>
              </p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={schedule} noValidate>
          <p>
            <small>
              Choose the interviewers, a time and a location. The system blocks
              double bookings of interviewers and candidates. The automatic
              Google Calendar availability check is added in the next step. For
              now, confirm availability yourself.
            </small>
          </p>
          <fieldset>
            <legend>Interviewers (1 to 5)</legend>
            {people.length === 0 && <p>No interviewer accounts exist yet.</p>}
            {people.map((p) => (
              <p key={p.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={sel.includes(p.id)}
                    onChange={() => toggle(p.id)}
                  />{" "}
                  {p.full_name}
                </label>
              </p>
            ))}
          </fieldset>
          <p>
            <label>
              Date{" "}
              <input
                type="date"
                min={todayLK()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>{" "}
            <label>
              Start time{" "}
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>{" "}
            <label>
              Duration{" "}
              <select
                value={mins}
                onChange={(e) => setMins(Number(e.target.value))}
              >
                {[30, 45, 60, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </label>
          </p>
          <p>
            <small>Times are in Sri Lanka time.</small>
          </p>
          <p>
            <label>
              Venue or meeting link{" "}
              <input
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                maxLength={300}
                style={{ width: 320 }}
              />
            </label>
          </p>
          <p>
            <label>
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />{" "}
              I have checked that the interviewers and the candidate are
              available at this time
            </label>
          </p>
          <button disabled={busy}>
            {busy ? "Scheduling…" : "Schedule interview"}
          </button>
        </form>
      )}
      {msg && <p role="alert">{msg}</p>}

      {past.length > 0 && (
        <>
          <h3>Earlier interviews</h3>
          <table>
            <thead>
              <tr>
                <th>Was scheduled for</th>
                <th>Status</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {past.map((i) => (
                <tr key={i.interview_id}>
                  <td>{fmtLK(i.starts_at)}</td>
                  <td>{i.status}</td>
                  <td>{i.cancel_reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
