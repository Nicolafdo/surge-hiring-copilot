export const EMPLOYMENT: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
};

export const ARRANGEMENT: Record<string, string> = {
  on_site: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
};

export const LEVEL: Record<string, string> = {
  junior: "Junior",
  mid: "Mid-level",
  senior: "Senior",
  lead: "Lead",
};

export const STAGE: Record<string, string> = {
  applied: "Applied",
  hr_screen: "HR screening",
  hr_shortlisted: "HR shortlisted",
  interview_invited: "Interview invited",
  interview: "Interview",
  final_review: "Final review",
  offer: "Offer",
  hired: "Hired",
  not_selected: "Not selected",
  withdrawn: "Withdrawn",
};

export const CV_CHECK: Record<string, string> = {
  pending_validation: "Check pending",
  valid: "Passed",
  held: "Held for review",
};

export const AI_STATUS: Record<string, string> = {
  parsed: "Analysed",
  failed: "Analysis failed",
  not_run: "Not run",
  declined: "Declined – manual review",
};

export const VERDICT: Record<string, string> = {
  met: "Met",
  partial: "Partially met",
  missing: "Missing",
};

export const OUTCOME: Record<string, string> = {
  suitable: "Suitable",
  not_suitable: "Not suitable",
  unsure: "Unsure",
};
export const BASIS: Record<string, string> = {
  manual: "Manual review",
  ai_assisted: "AI-assisted (score available as support)",
};

export const CANDIDATE_STAGE: Record<string, string> = {
  applied: "Application received",
  hr_screen: "Under review",
  hr_shortlisted: "Under review",
  interview_invited: "Invited to interview",
  interview: "Interview stage",
  final_review: "Final review",
  offer: "Offer stage",
  hired: "Hired",
  not_selected: "Not selected for this role",
  withdrawn: "Withdrawn",
};

export const HM_DECISION: Record<string, string> = {
  invited: "Invited to interview",
  not_invited: "Not invited",
};
