"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileBadge2,
  GitBranch,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const MODULES = [
  {
    icon: Briefcase,
    title: "Requisition & Position Control",
    desc: "Manage CA, Audit, Tax & Advisory openings with multi-recruiter ownership, approvals, and budget tracking.",
    color: "bg-blue-600 text-white",
    tag: "Jobs",
  },
  {
    icon: Users,
    title: "Central Candidate CRM",
    desc: "AI-assisted PDF/DOCX resume extraction, bulk import, duplicate detection, and full multi-position candidate timelines.",
    color: "bg-cyan-600 text-white",
    tag: "CRM",
  },
  {
    icon: GitBranch,
    title: "Customisable Drag-Drop Pipeline",
    desc: "Configure stage gates, SLA reminders, and role-based transitions per organisation with instant Kanban updates.",
    color: "bg-indigo-600 text-white",
    tag: "Pipeline",
  },
  {
    icon: ClipboardCheck,
    title: "Virtual Assessments & Analytics",
    desc: "Secure timed MCQ, Descriptive & Dropdown tests with expiring credentials, floating camera preview, and auto-scoring.",
    color: "bg-violet-600 text-white",
    tag: "Testing",
  },
  {
    icon: CalendarCheck2,
    title: "Google Meet & Email Automation",
    desc: "OAuth 2.0 Calendar + Meet link generation alongside custom Hostinger/SMTP templates and full communication logs.",
    color: "bg-emerald-600 text-white",
    tag: "Scheduling",
  },
  {
    icon: FileBadge2,
    title: "Offer PDF, Joining & EMS Handoff",
    desc: "Versioned Offer & Joining Letters sent as PDFs, document verification, and one-click Employee Management API transfer.",
    color: "bg-sky-600 text-white",
    tag: "Onboarding",
  },
];

const WORKFLOW_STEPS = [
  { step: "01", label: "Requisition", sub: "Approve vacancy & skills" },
  { step: "02", label: "AI Screening", sub: "Parse resumes & shortlist" },
  { step: "03", label: "Virtual Test", sub: "Timed evaluation & score" },
  { step: "04", label: "Google Meet", sub: "Structured panel scoring" },
  { step: "05", label: "Offer & Join", sub: "PDF letter & EMS sync" },
];

export function LandingPage({
  firstRun,
  onSignIn,
  onSignUp,
}: {
  firstRun?: boolean;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#172033]">
      {/* TOP BAR */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/paypeople-logo.png"
              alt="Paypeople"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-xs"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-lg font-bold tracking-tight text-[#172554]">Paypeople</span>
                <Badge className="bg-blue-50 text-[#2563EB] hover:bg-blue-50 border border-blue-200 text-[10px] font-semibold">
                  Recruitment
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-slate-500">by HKS Workspace</p>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#modules" className="hover:text-[#2563EB] transition-colors">Modules</a>
            <a href="#workflow" className="hover:text-[#2563EB] transition-colors">Hiring Workflow</a>
            <a href="#architecture" className="hover:text-[#2563EB] transition-colors">API &amp; Security</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={onSignIn}
              className="font-medium text-slate-700 hover:bg-slate-100 hover:text-[#172554]"
            >
              Sign In
            </Button>
            <Button
              size="sm"
              onClick={firstRun ? onSignUp : onSignIn}
              className="bg-[#2563EB] text-white hover:bg-[#1E3A8A] shadow-sm"
            >
              {firstRun ? "Setup Workspace" : "Open Workspace"} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-[#172554] via-[#1E3A8A] to-[#172554] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 left-12 h-80 w-80 rounded-full bg-blue-500/25 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="space-y-6 lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-white/10 px-3.5 py-1 text-xs font-medium text-cyan-200 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Enterprise Multi-Tenant Recruitment Operating System
            </div>

            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
              Precision Hiring From{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-200 to-emerald-300 bg-clip-text text-transparent">
                Application to Joining
              </span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
              Built for modern Chartered Accountancy firms, finance practices, and high-growth enterprises. Manage job requisitions, AI resume parsing, customizable Kanban pipelines, timed virtual tests, Google Meet interviews, offer PDFs, and API handoff to your Employee Management System — cleanly in one unified workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                size="lg"
                onClick={onSignIn}
                className="h-11 bg-[#06B6D4] px-6 font-semibold text-[#172554] hover:bg-cyan-300 shadow-lg shadow-cyan-500/20"
              >
                Launch Recruitment Portal <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={onSignUp}
                className="h-11 border-white/25 bg-white/10 px-5 font-medium text-white hover:bg-white/20 hover:text-white"
              >
                Create New Organisation
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4 border-t border-white/15">
              {[
                { val: "16+", lbl: "Hiring Reports" },
                { val: "API-First", lbl: "n8n & Claude Ready" },
                { val: "OAuth 2.0", lbl: "Google Meet + SMTP" },
                { val: "100%", lbl: "Tenant Isolated" },
              ].map((stat) => (
                <div key={stat.lbl}>
                  <p className="font-display text-xl font-bold text-white">{stat.val}</p>
                  <p className="text-xs text-slate-300">{stat.lbl}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* LIVE WORKSPACE PREVIEW PANEL */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08, ease: "easeOut" }}
            className="lg:col-span-5"
          >
            <div className="rounded-2xl border border-white/15 bg-white p-5 text-[#172033] shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-[#172554]">Paypeople Command Overview</span>
                </div>
                <Badge className="bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-50 text-[10px]">
                  Live Workflow
                </Badge>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[
                  { label: "Active Openings", val: "14", tone: "text-blue-600 bg-blue-50" },
                  { label: "In Pipeline", val: "128", tone: "text-cyan-700 bg-cyan-50" },
                  { label: "Offers Accepted", val: "19", tone: "text-emerald-700 bg-emerald-50" },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                    <p className="text-[10px] font-medium text-slate-500">{m.label}</p>
                    <p className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-lg font-bold tabular-nums ${m.tone}`}>
                      {m.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Active Stage Progression
                </p>
                {[
                  { name: "Article Assistant — Direct Tax", stage: "Virtual Assessment", pct: "w-3/4 bg-violet-500", status: "Auto-Scored" },
                  { name: "Senior Audit Associate", stage: "Partner Meet Round", pct: "w-4/5 bg-blue-600", status: "Google Meet" },
                  { name: "GST Compliance Manager", stage: "Offer Released (PDF)", pct: "w-11/12 bg-emerald-500", status: "EMS Ready" },
                ].map((row) => (
                  <div key={row.name} className="rounded-xl border border-slate-100 p-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#172033]">{row.name}</span>
                      <span className="text-[10px] font-medium text-slate-500">{row.status}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${row.pct}`} />
                      </div>
                      <span className="text-[10px] font-medium text-slate-500">{row.stage}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#172554] px-3.5 py-2.5 text-xs text-white">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-cyan-300" />
                  Standalone Recruitment + EMS REST Handoff
                </span>
                <span className="font-mono text-[10px] text-cyan-300">/api/v1</span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* MODULES BENTO */}
      <section id="modules" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <Badge className="bg-blue-50 text-[#2563EB] hover:bg-blue-50 border border-blue-200">Core Platform</Badge>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#172554] sm:text-3xl">
            Every Recruitment Workflow, Cohesively Engineered
          </h2>
          <p className="text-sm text-slate-600">
            Zero payroll or attendance bloat — Paypeople owns the complete candidate journey up to joining and transfers confirmed hires cleanly via API.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m, idx) => {
            const Icon = m.icon;
            return (
              <motion.div
                key={m.title}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.22, delay: idx * 0.04 }}
                className="pp-card pp-card-hover p-5"
              >
                <div className="flex items-center justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${m.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {m.tag}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-[#172033]">{m.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{m.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* WORKFLOW STRIP */}
      <section id="workflow" className="border-y border-slate-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">End-to-End Lifecycle</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#172554]">Structured Hiring Funnel in Five Clear Steps</h2>
            </div>
            <Button variant="outline" size="sm" onClick={onSignIn} className="border-slate-300 text-[#172554]">
              Explore Interactive Pipeline <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-5">
            {WORKFLOW_STEPS.map((w) => (
              <div key={w.step} className="rounded-xl border border-slate-200 bg-[#f5f7fb] p-4">
                <span className="font-mono text-xs font-bold text-[#06B6D4]">{w.step}</span>
                <p className="mt-1 font-display text-sm font-bold text-[#172554]">{w.label}</p>
                <p className="mt-0.5 text-xs text-slate-600">{w.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ARCHITECTURE & SECURITY */}
      <section id="architecture" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl bg-[#172554] p-7 text-white lg:col-span-7">
            <Badge className="bg-cyan-500/20 text-cyan-200 border-cyan-400/30 hover:bg-cyan-500/20">
              Integration &amp; Automation Ready
            </Badge>
            <h3 className="mt-3 font-display text-2xl font-bold">
              Built API-First for n8n, Anthropic Claude &amp; Your EMS
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Generate scoped API keys, inspect live Swagger/OpenAPI v1 docs, stream HMAC-signed webhooks on every recruitment event, connect Hostinger SMTP/Google OAuth, and transfer joined hires seamlessly.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                { icon: Code2, text: "Versioned REST /api/v1 & Swagger UI" },
                { icon: Zap, text: "HMAC-SHA256 Webhooks + Retry Queue" },
                { icon: Video, text: "Google Meet v2 + Calendar OAuth 2.0" },
                { icon: Mail, text: "Direct PDF Offer & Joining Dispatch" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.text} className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-medium">
                    <Icon className="h-4 w-4 text-cyan-300 shrink-0" />
                    <span>{item.text}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pp-card flex flex-col justify-between p-7 lg:col-span-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#172554]">
                <Lock className="h-5 w-5 text-[#2563EB]" />
                <h3 className="font-display text-lg font-bold">Enterprise Security &amp; Speed</h3>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-600">
                {[
                  "Strict multi-tenant organisation isolation & 6-tier RBAC",
                  "Hashed API keys & temporary assessment login credentials",
                  "Hybrid L1 LRU + Redis caching across dashboards & masters",
                  "Instant optimistic UI actions & server-side pagination",
                  "Complete audit logs for stages, marks, offers & transfers",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex items-center gap-2.5 pt-4 border-t border-slate-100">
              <Button className="flex-1 bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={onSignIn}>
                Sign In Now
              </Button>
              <Button variant="outline" onClick={onSignUp}>
                New Org
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-[#2563EB]" />
            <span className="font-semibold text-[#172554]">Paypeople Recruitment</span>
            <span>· by HKS Workspace</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1"><Award className="h-3.5 w-3.5 text-[#06B6D4]" /> CA &amp; Enterprise Hiring Suite</span>
            <span className="inline-flex items-center gap-1"><BarChart3 className="h-3.5 w-3.5 text-[#2563EB]" /> API v1 Ready</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
