"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, BarChart3, Menu } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth/AuthProvider";
import RoleGuard from "@/lib/components/RoleGuard";
import { NAV, ROLE_LABEL, HREF } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BarItem {
  key: string;
  label: string;
  count: number;
}

interface KpiCardItem {
  label: string;
  value: number;
  hint: string;
}

function DashboardContent() {
  const router = useRouter();
  const { user, profile } = useAuth();

  const [kpis, setKpis] = useState<KpiCardItem[]>([]);
  const [bars, setBars] = useState<BarItem[]>([]);
  const [chartTitle, setChartTitle] = useState("Pipeline Overview");
  const [chartSubtitle, setChartSubtitle] = useState(
    "Live application counts across Sprint 1 stages",
  );
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    if (!profile || !user) return;

    let active = true;
    async function loadRoleMetrics() {
      setLoadingStats(true);
      try {
        const role = profile!.role;

        if (role === "pm") {
          const { data: reqs } = await supabase
            .from("requisitions")
            .select("status, headcount, created_by")
            .eq("created_by", user!.id);

          if (!active) return;

          const rows = reqs ?? [];
          const totalReqs = rows.length;
          const waitingForHr = rows.filter(
            (r) => r.status === "submitted",
          ).length;
          const vacancyCreated = rows.filter(
            (r) => r.status === "vacancy_created",
          ).length;
          const totalHeadcount = rows.reduce(
            (sum, r) => sum + (Number(r.headcount) || 0),
            0,
          );

          setChartTitle("Requisition Status");
          setChartSubtitle("Your requisitions by current workflow state");
          setKpis([
            {
              label: "Total Requisitions",
              value: totalReqs,
              hint: "Submitted by your account",
            },
            {
              label: "Waiting for HR",
              value: waitingForHr,
              hint: "Status: submitted",
            },
            {
              label: "Vacancy Created",
              value: vacancyCreated,
              hint: "Converted into job postings",
            },
            {
              label: "Requested Headcount",
              value: totalHeadcount,
              hint: "Across your requisitions",
            },
          ]);
          setBars([
            {
              key: "submitted",
              label: "Submitted (Awaiting HR)",
              count: waitingForHr,
            },
            {
              key: "vacancy_created",
              label: "Vacancy Created",
              count: vacancyCreated,
            },
          ]);
          return;
        }

        if (role === "candidate") {
          const [{ data: myApps }, { data: consents }] = await Promise.all([
            supabase
              .from("applications")
              .select("status")
              .eq("candidate_id", user!.id),
            supabase
              .from("ai_consents")
              .select("consented")
              .eq("candidate_id", user!.id),
          ]);

          if (!active) return;

          const appRows = myApps ?? [];
          const stageCounts: Record<string, number> = {};
          for (const row of appRows) {
            if (row.status) {
              stageCounts[row.status] = (stageCounts[row.status] ?? 0) + 1;
            }
          }

          const activeCount = appRows.filter(
            (a) => !["not_selected", "withdrawn"].includes(a.status),
          ).length;
          const invitedCount = stageCounts["interview_invited"] ?? 0;
          const optedIn = (consents ?? []).filter((c) => c.consented).length;

          setChartTitle("My Application Stages");
          setChartSubtitle(
            "Current progress across your submitted applications",
          );
          setKpis([
            {
              label: "My Applications",
              value: appRows.length,
              hint: "Total submitted",
            },
            {
              label: "In Progress",
              value: activeCount,
              hint: "Active hiring stages",
            },
            {
              label: "Interview Invited",
              value: invitedCount,
              hint: "Invited to interview",
            },
            {
              label: "AI Consents Given",
              value: optedIn,
              hint: "Recorded consent entries",
            },
          ]);
          setBars([
            {
              key: "applied",
              label: "Applied",
              count: stageCounts["applied"] ?? 0,
            },
            {
              key: "hr_screen",
              label: "HR Screen",
              count: stageCounts["hr_screen"] ?? 0,
            },
            {
              key: "hr_shortlisted",
              label: "HR Shortlisted",
              count: stageCounts["hr_shortlisted"] ?? 0,
            },
            {
              key: "interview_invited",
              label: "Interview Invited",
              count: stageCounts["interview_invited"] ?? 0,
            },
          ]);
          return;
        }

        // Default / HR / Hiring Manager view
        const [{ data: apps }, { count: publishedCount }] = await Promise.all([
          supabase.from("applications").select("status"),
          supabase
            .from("vacancies")
            .select("*", { count: "exact", head: true })
            .eq("status", "published"),
        ]);

        if (!active) return;

        const countsByStatus: Record<string, number> = {};
        for (const row of apps ?? []) {
          if (row.status) {
            countsByStatus[row.status] = (countsByStatus[row.status] ?? 0) + 1;
          }
        }

        setChartTitle("Pipeline Overview");
        setChartSubtitle("Live application counts across Sprint 1 stages");
        setKpis([
          {
            label: "Published Vacancies",
            value: publishedCount ?? 0,
            hint: "Open for candidate applications",
          },
          {
            label: "Total Applications",
            value: apps?.length ?? 0,
            hint: "Visible under your account access",
          },
          {
            label: "HR Shortlisted",
            value: countsByStatus["hr_shortlisted"] ?? 0,
            hint: "Queued for Hiring Manager review",
          },
          {
            label: "Interview Invited",
            value: countsByStatus["interview_invited"] ?? 0,
            hint: "Invited to interview round",
          },
        ]);
        setBars([
          {
            key: "applied",
            label: "Applied",
            count: countsByStatus["applied"] ?? 0,
          },
          {
            key: "hr_screen",
            label: "HR Screen",
            count: countsByStatus["hr_screen"] ?? 0,
          },
          {
            key: "hr_shortlisted",
            label: "HR Shortlisted",
            count: countsByStatus["hr_shortlisted"] ?? 0,
          },
          {
            key: "interview_invited",
            label: "Interview Invited",
            count: countsByStatus["interview_invited"] ?? 0,
          },
          {
            key: "not_selected",
            label: "Not Selected",
            count: countsByStatus["not_selected"] ?? 0,
          },
        ]);
      } finally {
        if (active) setLoadingStats(false);
      }
    }

    loadRoleMetrics();
    return () => {
      active = false;
    };
  }, [profile, user]);

  if (!profile) {
    return (
      <main className="min-h-screen bg-background text-foreground p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Loading workspace...
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const roleTitle = ROLE_LABEL[profile.role] ?? profile.role;
  const menuItems = NAV[profile.role] ?? [];
  const maxBarCount = Math.max(1, ...bars.map((d) => d.count));

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Surge Global · Hiring Copilot
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {roleTitle} dashboard
            </h1>
            <p className="text-sm text-muted-foreground">
              Signed in as{" "}
              <span className="font-medium text-foreground">{user?.email}</span>
            </p>
          </div>

          <Button
            variant="outline"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/login/");
            }}
          >
            Sign out
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((item) => (
            <Card key={item.label}>
              <CardHeader className="pb-2">
                <CardDescription>{item.label}</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {loadingStats ? "—" : item.value}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {item.hint}
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Menu className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">Menu</CardTitle>
              </div>
              <CardDescription>
                Actions available for {roleTitle}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y border-t">
                {menuItems.map((item) => {
                  const href = HREF[item];
                  const rowContent = (
                    <div className="flex items-center justify-between px-6 py-3.5 text-sm transition-colors hover:bg-accent/50">
                      <span className="font-medium text-foreground">
                        {item}
                      </span>
                      {href ? (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Soon
                        </span>
                      )}
                    </div>
                  );

                  return (
                    <li key={item}>
                      {href ? (
                        <Link href={href} className="block">
                          {rowContent}
                        </Link>
                      ) : (
                        rowContent
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">
                  {chartTitle}
                </CardTitle>
              </div>
              <CardDescription>{chartSubtitle}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingStats ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Loading live data...
                </p>
              ) : (
                bars.map((row) => {
                  const widthPct = Math.round((row.count / maxBarCount) * 100);
                  return (
                    <div key={row.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{row.label}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  );
}

export default function Dashboard() {
  return (
    <RoleGuard>
      <DashboardContent />
    </RoleGuard>
  );
}
