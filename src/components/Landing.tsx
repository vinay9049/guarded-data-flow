import { Link } from "@tanstack/react-router";
import { Shield, FileCheck, Clock, Eye, Lock, Activity, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
              <Shield className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">SecureContract</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/auth">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link to="/auth" search={{ mode: "signup" }}>
              <Button size="sm" className="bg-gradient-primary text-primary-foreground hover:opacity-90">
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-hero" />
        <div className="absolute inset-0 grid-pattern opacity-40" />
        <div className="relative mx-auto max-w-7xl px-6 py-24 md:py-32">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              End-to-end audited data sharing
            </div>
            <h1 className="text-5xl font-bold tracking-tight md:text-7xl">
              Share data.
              <br />
              <span className="bg-gradient-primary bg-clip-text text-transparent">
                Control access.
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              SecureContract gives you time-bound, consumer-specific contracts for every data
              asset — with cryptographic audit trails for every login, upload, and access attempt.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <Link to="/auth" search={{ mode: "signup" }}>
                <Button size="lg" className="bg-gradient-primary text-primary-foreground hover:opacity-90">
                  Create free account <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/auth">
                <Button size="lg" variant="outline">Sign in</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="mb-16 text-center">
          <h2 className="text-4xl font-bold tracking-tight">Built for regulated data</h2>
          <p className="mt-4 text-muted-foreground">Three simple roles. Zero guesswork.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { icon: FileCheck, title: "Smart contracts", text: "Every data asset is gated by a contract with an authorized consumer and a fixed expiry." },
            { icon: Clock, title: "Time-bound access", text: "Contracts auto-revoke after expiry. No stale credentials, no long-tail leaks." },
            { icon: Activity, title: "Full audit log", text: "Logins, uploads, and access attempts — success or denied — are permanently recorded." },
            { icon: Lock, title: "Row-level security", text: "Database-enforced permissions. Consumers only see what contracts allow." },
            { icon: Eye, title: "Admin oversight", text: "A dedicated admin panel surfaces every security event across the platform." },
            { icon: Shield, title: "Role separation", text: "Providers, consumers, and admins each get a purpose-built workspace." },
          ].map(({ icon: Icon, title, text }) => (
            <div
              key={title}
              className="group relative overflow-hidden rounded-xl border border-border bg-gradient-card p-6 shadow-card transition-all hover:border-primary/40"
            >
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border/50 py-8 text-center text-xs text-muted-foreground">
        SecureContract · Secure data sharing, audited by default
      </footer>
    </div>
  );
}
