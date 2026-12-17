"use client";

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function Home() {
  const { user, loading } = useAuth();

  return (
    <main className="relative min-h-screen overflow-hidden bg-background text-foreground">
      {/* Subtle ambient glow unique to the landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[420px] bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.14),transparent_65%)]"
      />

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-primary" />
          <span className="text-sm font-semibold tracking-tight">
            Surge Hiring Copilot
          </span>
          <Badge variant="outline" className="hidden sm:inline-flex">
            Surge Global
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {!loading &&
            (user ? (
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/dashboard/" />}
              >
                Go to dashboard
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  nativeButton={false}
                  render={<Link href="/login/" />}
                >
                  Log in
                </Button>
                <Button
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/register/" />}
                >
                  Register
                </Button>
              </>
            ))}
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-12 md:py-20 lg:grid-cols-12">
        {/* Left: Hero statement & actions */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3.5 py-1 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-foreground" />
            AI-assisted recruitment for Surge Global
          </div>

          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl lg:leading-[1.08]">
            Hiring clarity, with people in the driver&apos;s seat.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Surfaces evidence from CVs, respects candidate consent choices, and
            keeps every screening, shortlist, and interview decision squarely
            with your team.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading...</p>
            ) : user ? (
              <Button
                size="lg"
                nativeButton={false}
                render={<Link href="/dashboard/" />}
              >
                Go to dashboard
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <>
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<Link href="/login/" />}
                >
                  Log in
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/register/" />}
                >
                  <UserPlus className="mr-2 h-4 w-4" />
                  Register
                </Button>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-6 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-foreground/80" />
              Opt-in &amp; revocable AI consent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-foreground/80" />
              Human-led shortlists &amp; decisions
            </span>
          </div>
        </div>

        {/* Right: Minimal visual showcase of how the copilot works */}
        <div className="lg:col-span-5">
          <Card className="border-border/80 bg-card/60 shadow-2xl">
            <CardContent className="space-y-5 p-6">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    How it works
                  </p>
                  <p className="text-sm font-semibold">
                    Decision support, never auto-reject
                  </p>
                </div>
                <Badge variant="secondary">Human-led</Badge>
              </div>

              <div className="space-y-4 text-sm">
                <div className="rounded-lg border bg-background/60 p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>01 · Consent first</span>
                    <span>Candidate choice</span>
                  </div>
                  <p className="mt-1 text-foreground/90">
                    Candidates choose AI-assisted review or manual-only
                    screening and can withdraw consent anytime.
                  </p>
                </div>

                <div className="rounded-lg border bg-background/60 p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>02 · Evidence &amp; context</span>
                    <span>Decision support</span>
                  </div>
                  <p className="mt-1 text-foreground/90">
                    Structured requirement highlights and CV evidence help HR
                    and hiring managers compare fit.
                  </p>
                </div>

                <div className="rounded-lg border bg-background/60 p-3.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>03 · Final call</span>
                    <span>Your team</span>
                  </div>
                  <p className="mt-1 text-foreground/90">
                    Role-specific views keep requisitions, shortlists, and
                    interviews moving without automating people out.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
