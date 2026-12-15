"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { HM_DECISION, OUTCOME } from "@/lib/labels";

type R = {
  application_id: string;
  full_name: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  match_score: number | null;
  must_met: number | null;
  must_total: number | null;
  nice_met: number | null;
  nice_total: number | null;
  rank_no: number | null;
  is_tied: boolean;
  latest_outcome: string | null;
  hm_decision: string | null;
};

function Shortlist() {
  const id = useSearchParams().get("id");
  const [rows, setRows] = useState<R[] | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    if (!id) {
      setState("missing");
      return;
    }
    supabase
      .rpc("hm_shortlist", { p_vacancy_id: id })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setState("missing");
          return;
        }
        setRows(data as R[]);
        setState("ok");
      });
  }, [id]);

  if (state === "loading") return <p className="p-8">Loading…</p>;
  if (state === "missing" || !rows)
    return (
      <main className="p-8">
        <p role="alert">This vacancy is not available.</p>
        <Link href="/shortlists/">Back</Link>
      </main>
    );

  const anyTie = rows.some((r) => r.is_tied && r.hm_decision === null);

  return (
    <main className="p-8">
      <p>
        <Link href="/shortlists/">← My vacancies</Link>
      </p>
      <h1>HR shortlist</h1>
      <p>
        <small>
          This is HR&apos;s shortlist. The ranking and scores are decision
          support only. You decide who to invite to interview.
        </small>
      </p>
      {anyTie && (
        <p role="status">
          Candidates with equal results are marked Tied. The system does not
          choose between them: you decide, and you must record a reason for
          anyone you decide not to invite.
        </p>
      )}
      {rows.length === 0 ? (
        <p>HR has not shortlisted any candidates yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Candidate</th>
              <th>Score</th>
              <th>Must-have met</th>
              <th>Nice-to-have met</th>
              <th>HR screening</th>
              <th>Your decision</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.application_id}>
                <td>
                  {r.rank_no === null
                    ? "—"
                    : `${r.rank_no}${r.is_tied ? "=" : ""}`}
                  {r.is_tied && <small> (Tied)</small>}
                </td>
                <td>
                  <Link href={`/shortlists/candidate/?id=${r.application_id}`}>
                    {r.full_name}
                  </Link>
                </td>
                <td>
                  {r.match_score === null
                    ? "No AI score (manual review)"
                    : Number(r.match_score).toFixed(2)}
                </td>
                <td>
                  {r.must_met === null ? "—" : `${r.must_met}/${r.must_total}`}
                </td>
                <td>
                  {r.nice_met === null ? "—" : `${r.nice_met}/${r.nice_total}`}
                </td>
                <td>{r.latest_outcome ? OUTCOME[r.latest_outcome] : "—"}</td>
                <td>
                  {r.hm_decision
                    ? HM_DECISION[r.hm_decision]
                    : "Awaiting your decision"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hiring_manager"]}>
      <Suspense fallback={<p className="p-8">Loading…</p>}>
        <Shortlist />
      </Suspense>
    </RoleGuard>
  );
}
