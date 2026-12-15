"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";
import { OUTCOME, STAGE } from "@/lib/labels";

type Vac = {
  id: string;
  title: string;
  status: string;
  hiring_manager_id: string | null;
};
type Hm = { id: string; full_name: string };
type R = {
  application_id: string;
  full_name: string;
  status: string;
  applied_at: string;
  ai_consent: boolean | null;
  cv_status: string;
  match_score: number | null;
  must_met: number | null;
  must_total: number | null;
  nice_met: number | null;
  nice_total: number | null;
  rank_no: number | null;
  is_tied: boolean;
  latest_outcome: string | null;
};

const why = (r: R) =>
  r.ai_consent !== true
    ? "Declined AI – manual review"
    : r.cv_status !== "valid"
      ? "CV held or pending – manual review"
      : "Not analysed or matched yet";

function Screening() {
  const [vacs, setVacs] = useState<Vac[] | null>(null);
  const [vac, setVac] = useState("");
  const [rows, setRows] = useState<R[] | null>(null);
  const [target, setTarget] = useState(5);
  const [err, setErr] = useState("");
  const [hms, setHms] = useState<Hm[]>([]);
  const [hmSel, setHmSel] = useState("");
  const [hmMsg, setHmMsg] = useState("");
  const [hmBusy, setHmBusy] = useState(false);

  useEffect(() => {
    supabase
      .from("vacancies")
      .select("id, title, status, hiring_manager_id")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setErr("Could not load vacancies.");
          return;
        }
        const list = (data as Vac[]) ?? [];
        setVacs(list);
        if (list.length) setVac(list[0].id);
      });
    supabase
      .rpc("hr_list_hiring_managers")
      .then(({ data }) => setHms((data as Hm[]) ?? []));
  }, []);

  useEffect(() => {
    if (!vac) return;
    setRows(null);
    supabase
      .rpc("hr_ranked_applications", { p_vacancy_id: vac })
      .then(({ data, error }) => {
        if (error) {
          console.error(error);
          setErr("Could not load candidates.");
          return;
        }
        setErr("");
        setRows(data as R[]);
      });
  }, [vac]);

  const current = vacs?.find((v) => v.id === vac);
  useEffect(() => {
    setHmSel(current?.hiring_manager_id ?? "");
    setHmMsg("");
  }, [vac, current?.hiring_manager_id]);

  async function assignHm() {
    setHmMsg("");
    setHmBusy(true);
    const { error } = await supabase.rpc("hr_set_hiring_manager", {
      p_vacancy_id: vac,
      p_manager_id: hmSel || null,
    });
    setHmBusy(false);
    if (error) {
      console.error(error);
      setHmMsg("Could not save the hiring manager.");
      return;
    }
    setVacs((list) =>
      (list ?? []).map((v) =>
        v.id === vac ? { ...v, hiring_manager_id: hmSel || null } : v,
      ),
    );
    setHmMsg("Saved.");
  }

  const ranked = useMemo(
    () => (rows ?? []).filter((r) => r.rank_no !== null),
    [rows],
  );
  const manual = useMemo(
    () =>
      (rows ?? []).filter(
        (r) => r.rank_no === null && r.status !== "not_selected",
      ),
    [rows],
  );
  const rejected = useMemo(
    () => (rows ?? []).filter((r) => r.status === "not_selected"),
    [rows],
  );
  const within = ranked.filter((r) => (r.rank_no as number) <= target);
  const tieAtCutoff = within.length > target;
  const edgeRank = within.length ? within[within.length - 1].rank_no : null;

  return (
    <main className="p-8">
      <h1>Screening and shortlist</h1>
      <p>
        <small>
          The ranking is decision support only. It cannot shortlist or reject
          anyone. Open a candidate to record your screening outcome and to
          shortlist.
        </small>
      </p>
      {err && <p role="alert">{err}</p>}
      {!vacs && !err && <p>Loading…</p>}
      {vacs && vacs.length === 0 && <p>No vacancies yet.</p>}
      {vacs && vacs.length > 0 && (
        <>
          <p>
            <label>
              Vacancy{" "}
              <select value={vac} onChange={(e) => setVac(e.target.value)}>
                {vacs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} ({v.status})
                  </option>
                ))}
              </select>
            </label>{" "}
            <label>
              Target shortlist size{" "}
              <input
                type="number"
                min={1}
                max={200}
                value={target}
                style={{ width: 70 }}
                onChange={(e) =>
                  setTarget(
                    Math.min(200, Math.max(1, Number(e.target.value) || 1)),
                  )
                }
              />
            </label>
          </p>

          <section className="my-4 border p-4">
            <p>
              <label>
                Hiring manager for this vacancy{" "}
                <select
                  value={hmSel}
                  onChange={(e) => setHmSel(e.target.value)}
                >
                  <option value="">Not assigned</option>
                  {hms.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.full_name}
                    </option>
                  ))}
                </select>
              </label>{" "}
              <button
                disabled={
                  hmBusy || hmSel === (current?.hiring_manager_id ?? "")
                }
                onClick={assignHm}
              >
                {hmBusy ? "Saving…" : "Save"}
              </button>
            </p>
            {!current?.hiring_manager_id && (
              <p role="status">
                No hiring manager is assigned, so nobody can review this
                shortlist or invite candidates yet.
              </p>
            )}
            {hmMsg && <p>{hmMsg}</p>}
          </section>

          {!rows && !err && <p>Loading candidates…</p>}
          {rows && (
            <>
              <h2>Ranked candidates (AI-assisted, consented)</h2>
              {ranked.length === 0 ? (
                <p>No candidates have been matched yet.</p>
              ) : (
                <>
                  {tieAtCutoff && (
                    <p role="status">
                      {within.length} candidates are shown within a target of{" "}
                      {target}, because of ties at rank {edgeRank}. Everyone
                      tied is shown, and the system does not choose between
                      them.
                    </p>
                  )}
                  <table>
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Candidate</th>
                        <th>Score</th>
                        <th>Must-have met</th>
                        <th>Nice-to-have met</th>
                        <th>Stage</th>
                        <th>Screening outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranked.map((r, i) => {
                        const prev = i > 0 ? ranked[i - 1] : null;
                        const cut =
                          prev &&
                          (prev.rank_no as number) <= target &&
                          (r.rank_no as number) > target;
                        return (
                          <React.Fragment key={r.application_id}>
                            {cut && (
                              <tr>
                                <td colSpan={7}>
                                  <em>
                                    — target of {target} reached; candidates
                                    below are beyond the cut-off —
                                  </em>
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td>
                                {r.rank_no}
                                {r.is_tied ? "=" : ""}{" "}
                                {r.is_tied && <small>(Tied)</small>}
                              </td>
                              <td>
                                <Link
                                  href={`/applications/view/?id=${r.application_id}`}
                                >
                                  {r.full_name}
                                </Link>
                              </td>
                              <td>{Number(r.match_score).toFixed(2)}</td>
                              <td>
                                {r.must_met}/{r.must_total}
                              </td>
                              <td>
                                {r.nice_met}/{r.nice_total}
                              </td>
                              <td>{STAGE[r.status] ?? r.status}</td>
                              <td>
                                {r.latest_outcome
                                  ? OUTCOME[r.latest_outcome]
                                  : "—"}
                              </td>
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                  <p>
                    <small>
                      Equal scores share a rank. Ties are broken only by
                      must-haves fully met, then nice-to-haves fully met.
                      Candidates still equal are shown as tied, listed by
                      application time, which has no ranking meaning.
                    </small>
                  </p>
                </>
              )}

              <h2>Manual review (no AI score)</h2>
              {manual.length === 0 ? (
                <p>None.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Reason</th>
                      <th>Applied</th>
                      <th>Stage</th>
                      <th>Screening outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manual.map((r) => (
                      <tr key={r.application_id}>
                        <td>
                          <Link
                            href={`/applications/view/?id=${r.application_id}`}
                          >
                            {r.full_name}
                          </Link>
                        </td>
                        <td>{why(r)}</td>
                        <td>{new Date(r.applied_at).toLocaleDateString()}</td>
                        <td>{STAGE[r.status] ?? r.status}</td>
                        <td>
                          {r.latest_outcome ? OUTCOME[r.latest_outcome] : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {rejected.length > 0 && (
                <>
                  <h2>Not selected</h2>
                  <ul>
                    {rejected.map((r) => (
                      <li key={r.application_id}>
                        <Link
                          href={`/applications/view/?id=${r.application_id}`}
                        >
                          {r.full_name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <RoleGuard allow={["hr"]}>
      <Screening />
    </RoleGuard>
  );
}
