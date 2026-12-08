"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps } from "@/lib/time";
import { CANDIDATE_STAGE } from "@/lib/labels";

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
    <main className="p-8">
      <h1>My applications</h1>
      <p>
        <Link href="/jobs/">Browse open vacancies</Link>
      </p>
      {err && <p role="alert">{err}</p>}
      {msg && <p role="status">{msg}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && rows.length === 0 && (
        <p>You have not applied for any vacancies yet.</p>
      )}
      {rows?.map((r) => (
        <section key={r.application_id} className="mt-4 border p-4">
          <h2>{r.vacancy_title}</h2>
          <p>
            Applied on{" "}
            {new Date(r.applied_at).toLocaleDateString("en-GB", {
              timeZone: "Asia/Colombo",
            })}
          </p>
          <p>
            <strong>Status: {CANDIDATE_STAGE[r.status] ?? r.status}</strong>
          </p>

          {r.interview_starts && r.interview_ends && r.interview_location && (
            <div className="my-2 border p-3">
              <p>
                <strong>Your interview: {fmtLK(r.interview_starts)}</strong>
              </p>
              <p>
                Location:{" "}
                {isHttps(r.interview_location) ? (
                  <a
                    href={r.interview_location}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {r.interview_location}
                  </a>
                ) : (
                  r.interview_location
                )}
              </p>
              {r.interview_panel && r.interview_panel.length > 0 && (
                <p>Interviewers: {r.interview_panel.join(", ")}</p>
              )}
              <button
                type="button"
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
              </button>
            </div>
          )}
          {r.status === "interview_invited" && !r.interview_starts && (
            <p>
              You have been invited to interview. The time will appear here once
              it is confirmed.
            </p>
          )}

          <p>
            AI-assisted screening:{" "}
            {r.ai_consent === true
              ? "you agreed"
              : "you chose manual review only"}
          </p>
          {r.ai_consent === true && (
            <button
              type="button"
              disabled={busyId === r.application_id}
              onClick={() => withdraw(r)}
            >
              Withdraw my AI consent
            </button>
          )}
        </section>
      ))}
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
