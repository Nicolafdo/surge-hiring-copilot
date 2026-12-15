"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import RoleGuard from "@/lib/components/RoleGuard";

type V = {
  vacancy_id: string;
  title: string;
  status: string;
  closing_date: string;
  awaiting: number;
  invited: number;
};

function List() {
  const [rows, setRows] = useState<V[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("hm_my_vacancies").then(({ data, error }) => {
      if (error) {
        console.error(error);
        setErr("Could not load your vacancies.");
        return;
      }
      setRows(data as V[]);
    });
  }, []);

  return (
    <main className="p-8">
      <h1>Shortlists to review</h1>
      {err && <p role="alert">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && rows.length === 0 && (
        <p>No vacancies are assigned to you yet.</p>
      )}
      {rows && rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Vacancy</th>
              <th>Status</th>
              <th>Closing date</th>
              <th>Awaiting your decision</th>
              <th>Invited</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.vacancy_id}>
                <td>{v.title}</td>
                <td>{v.status}</td>
                <td>{v.closing_date}</td>
                <td>{v.awaiting}</td>
                <td>{v.invited}</td>
                <td>
                  <Link href={`/shortlists/vacancy/?id=${v.vacancy_id}`}>
                    Review shortlist
                  </Link>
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
      <List />
    </RoleGuard>
  );
}
