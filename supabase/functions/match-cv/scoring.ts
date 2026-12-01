export type Verdict = "met" | "partial" | "missing";
export type Kind = "must" | "nice";
export type Req = { id: number; kind: Kind; text: string };
export type Result = {
  id: number;
  kind: Kind;
  requirement: string;
  verdict: Verdict;
  evidence: string | null;
  flag: string | null;
};

const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// A quote counts only if its words appear, in order, in the CV text.
export function verifyEvidence(cvText: string, quote: string): boolean {
  const q = norm(quote);
  if (q.length < 3) return false;
  return (" " + norm(cvText) + " ").includes(" " + q + " ");
}

const POINTS: Record<Verdict, number> = { met: 1, partial: 0.5, missing: 0 };

export function computeScore(results: Result[]) {
  const must = results.filter((r) => r.kind === "must");
  const nice = results.filter((r) => r.kind === "nice");
  const avg = (xs: Result[]) =>
    xs.length
      ? xs.reduce((s, r) => s + POINTS[r.verdict], 0) / xs.length
      : null;
  const m = avg(must);
  const n = avg(nice);
  let score = 0;
  if (m !== null && n !== null) score = 100 * (0.7 * m + 0.3 * n);
  else if (m !== null) score = 100 * m;
  else if (n !== null) score = 100 * n;
  return {
    score: Math.round(score * 100) / 100,
    must_met: must.filter((r) => r.verdict === "met").length,
    must_total: must.length,
    nice_met: nice.filter((r) => r.verdict === "met").length,
    nice_total: nice.length,
  };
}
