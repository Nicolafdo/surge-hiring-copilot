"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { downloadIcs } from "@/lib/ics";
import { fmtLK, isHttps } from "@/lib/time";

type Row = {
  interview_id: string;
  starts_at: string;
  ends_at: string;
  location: string;
  candidate_name: string;
  vacancy_title: string;
  panel: string[];
};

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("my_interviews").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load your interviews.");
        return;
      }
      setRows(data as Row[]);
    });
  }, []);

  return (
    <main className="p-8">
      <h1>My interviews</h1>
      {err && <p role="alert">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && rows.length === 0 && <p>You have no upcoming interviews.</p>}
      {rows?.map((r) => (
        <section key={r.interview_id} className="mt-4 border p-4">
          <h2>{r.vacancy_title}</h2>
          <p>
            <strong>{fmtLK(r.starts_at)}</strong>
          </p>
          <p>Candidate: {r.candidate_name}</p>
          <p>
            Location:{" "}
            {isHttps(r.location) ? (
              <a href={r.location} target="_blank" rel="noopener noreferrer">
                {r.location}
              </a>
            ) : (
              r.location
            )}
          </p>
          <p>Panel: {r.panel.join(", ")}</p>
          <button
            type="button"
            onClick={() =>
              downloadIcs({
                id: r.interview_id,
                title: `Interview: ${r.vacancy_title}`,
                start: r.starts_at,
                end: r.ends_at,
                location: r.location,
                description: `Candidate: ${r.candidate_name}. Panel: ${r.panel.join(", ")}`,
              })
            }
          >
            Add to calendar (.ics)
          </button>
        </section>
      ))}
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["interviewer"]}>
      <List />
    </RoleGuard>
  );
}
