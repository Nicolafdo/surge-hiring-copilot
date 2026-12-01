"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { AI_STATUS, CV_CHECK, STAGE } from "@/lib/labels";

type Row = {
  application_id: string;
  vacancy_id: string;
  vacancy_title: string;
  status: string;
  applied_at: string;
  full_name: string;
  ai_consent: boolean | null;
  cv_status: string;
  cv_hold_reason: string | null;
  ai_status: string;
  match_score: number | null;
};

function List() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [vac, setVac] = useState("");
  const [stage, setStage] = useState("");
  const [sort, setSort] = useState<"applied" | "score">("applied");

  useEffect(() => {
    supabase.rpc("hr_list_applications").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load applications.");
        return;
      }
      setRows(data as Row[]);
    });
  }, []);

  const vacancies = useMemo(() => {
    const m = new Map<string, string>();
    rows?.forEach((r) => m.set(r.vacancy_id, r.vacancy_title));
    return [...m.entries()];
  }, [rows]);

  const shown = (rows ?? [])
    .filter(
      (r) => (!vac || r.vacancy_id === vac) && (!stage || r.status === stage),
    )
    .sort((a, b) =>
      sort === "score"
        ? Number(b.match_score ?? -1) - Number(a.match_score ?? -1)
        : 0,
    );

  return (
    <main className="p-8">
      <h1>Applications</h1>
      {err && <p role="alert">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && (
        <>
          <p>
            <label>
              Vacancy{" "}
              <select value={vac} onChange={(e) => setVac(e.target.value)}>
                <option value="">All</option>
                {vacancies.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>{" "}
            <label>
              Stage{" "}
              <select value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="">All</option>
                {Object.entries(STAGE).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>{" "}
            <label>
              Sort by{" "}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as "applied" | "score")}
              >
                <option value="applied">Newest first</option>
                <option value="score">Match score (high to low)</option>
              </select>
            </label>
          </p>
          {shown.length === 0 ? (
            <p>No applications found.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Vacancy</th>
                  <th>Applied</th>
                  <th>Stage</th>
                  <th>AI consent</th>
                  <th>CV safety check</th>
                  <th>AI analysis</th>
                  <th>Match score</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.application_id}>
                    <td>
                      <Link href={`/applications/view/?id=${r.application_id}`}>
                        {r.full_name}
                      </Link>
                    </td>
                    <td>{r.vacancy_title}</td>
                    <td>{new Date(r.applied_at).toLocaleDateString()}</td>
                    <td>{STAGE[r.status] ?? r.status}</td>
                    <td>
                      {r.ai_consent === null
                        ? "—"
                        : r.ai_consent
                          ? "Yes"
                          : "No – manual review"}
                    </td>
                    <td>{CV_CHECK[r.cv_status] ?? r.cv_status}</td>
                    <td>{AI_STATUS[r.ai_status] ?? r.ai_status}</td>
                    <td>
                      {r.match_score === null
                        ? "—"
                        : Number(r.match_score).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <List />
    </RoleGuard>
  );
}
