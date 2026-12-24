"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Briefcase,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileBadge2,
  Filter,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ErrorState,
  FilterBar,
  MetricCard,
  MotionPage,
  PageHeader,
} from "@/components/design/primitives";
import { DashboardSkeleton } from "@/components/design/skeletons";
import { apiClient, SessionUser } from "@/lib/client";
import { APPLICATION_STATUSES, CANDIDATE_SOURCES, STAGE_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

const PIE_COLORS = ["#2563EB", "#06B6D4", "#16A34A", "#8B5CF6", "#F59E0B", "#0891B2", "#64748B", "#DC2626"];

export function DashboardView({
  user,
  onNavigate,
}: {
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
}) {
  const [filters, setFilters] = useState({
    from: "",
    to: "",
    department: "",
    jobId: "",
    recruiterId: "",
    source: "",
    status: "",
  });

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["dashboard", user.organizationId, filters],
    queryFn: () =>
      apiClient.dashboard(
        Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v || undefined]))
      ),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  if (isLoading && !data) {
    return <DashboardSkeleton />;
  }

  if (isError && !data) {
    return (
      <MotionPage className="space-y-6">
        <PageHeader
          title="Recruitment Dashboard"
          description={`${user.organizationName} · Live hiring funnel, conversions & pipeline overview`}
        />
        <ErrorState
          title="Unable to load dashboard metrics"
          message={error instanceof Error ? error.message : "Network or database error"}
          onRetry={() => refetch()}
        />
      </MotionPage>
    );
  }

  const s = data?.stats;

  const kpis = s
    ? [
        { label: "Total Candidates", value: s.totalCandidates, icon: Users, accent: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400", nav: { view: "candidates" } as NavState },
        { label: "New Applications", value: s.newApplications, icon: Briefcase, accent: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400", nav: { view: "applications" } as NavState },
        { label: "Active Openings", value: s.activeJobOpenings, icon: Briefcase, accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400", nav: { view: "jobs" } as NavState },
        { label: "Under Screening", value: s.underScreening, icon: Filter, accent: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400", nav: { view: "pipeline" } as NavState },
        { label: "Shortlisted", value: s.shortlisted, icon: UserCheck, accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400", nav: { view: "pipeline" } as NavState },
        { label: "Pending Assessments", value: s.pendingAssessments ?? 0, icon: ClipboardCheck, accent: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400", nav: { view: "assessments" } as NavState },
        { label: "Interviews Scheduled", value: s.interviewsScheduled, icon: CalendarClock, accent: "bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400", nav: { view: "interviews" } as NavState },
        { label: "Interviews Done", value: s.interviewsCompleted, icon: CalendarCheck2, accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400", nav: { view: "feedback" } as NavState },
        { label: "Selected", value: s.selectedCandidates, icon: UserCheck, accent: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300", nav: { view: "offers" } as NavState },
        { label: "Offers Released", value: s.offersReleased, icon: FileBadge2, accent: "bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400", nav: { view: "offers" } as NavState },
        { label: "Offers Accepted", value: s.offersAccepted, icon: CheckCircle2, accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400", nav: { view: "joining" } as NavState },
        { label: "Candidates Joined", value: s.candidatesJoined, icon: CheckCircle2, accent: "bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-400", nav: { view: "joining" } as NavState },
        { label: "On Hold", value: s.onHoldCandidates, icon: PauseCircle, accent: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400", nav: { view: "pipeline" } as NavState },
        { label: "Rejected / Dropouts", value: s.rejectedCandidates + s.candidateDropouts, icon: s.rejectedCandidates > 0 ? UserX : UserMinus, accent: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400", nav: { view: "applications" } as NavState },
      ]
    : [];

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Recruitment Dashboard"
        description={`${user.organizationName} · Live hiring funnel, interview velocity, assessments & pipeline health`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "jobs", quickCreate: true })}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Job
            </Button>
            <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "candidates", quickCreate: true })}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Candidate
            </Button>
            <Button variant="outline" size="sm" onClick={() => onNavigate({ view: "interviews", quickCreate: true })}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Interview
            </Button>
            <Button variant="outline" size="sm" onClick={() => refetch()} title="Refresh live metrics">
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin text-primary" : ""}`} /> Refresh
            </Button>
            <Button size="sm" className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => onNavigate({ view: "pipeline" })}>
              Open Pipeline <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </>
        }
      />

      {/* Unified Filter Bar */}
      <FilterBar>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <Input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            aria-label="Date from"
            className="h-8 text-xs"
          />
          <Input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            aria-label="Date to"
            className="h-8 text-xs"
          />
          <Select value={filters.department || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, department: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {data?.filters.departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.jobId || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, jobId: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Position" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Positions</SelectItem>
              {data?.filters.jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.source || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, source: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              {CANDIDATE_SOURCES.map((src) => <SelectItem key={src} value={src}>{src}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.status || "all"} onValueChange={(v) => setFilters((f) => ({ ...f, status: v === "all" ? "" : v }))}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {APPLICATION_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {activeFilterCount > 0 && (
          <div className="mt-2.5 flex items-center justify-end gap-2 border-t pt-2">
            <span className="text-[11px] text-muted-foreground">{activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} active</span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setFilters({ from: "", to: "", department: "", jobId: "", recruiterId: "", source: "", status: "" })}
            >
              <RotateCcw className="mr-1 h-3 w-3" /> Reset Filters
            </Button>
          </div>
        )}
      </FilterBar>

      {/* Conversion Ratio Highlights */}
      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="pp-card border-l-4 border-l-[#2563EB] p-4">
            <p className="text-xs font-medium text-muted-foreground">Interview Conversion Ratio</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#2563EB]">{s.interviewConversionRatio}%</p>
          </div>
          <div className="pp-card border-l-4 border-l-[#06B6D4] p-4">
            <p className="text-xs font-medium text-muted-foreground">Selection Ratio</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#0891B2]">{s.selectionRatio}%</p>
          </div>
          <div className="pp-card border-l-4 border-l-[#16A34A] p-4">
            <p className="text-xs font-medium text-muted-foreground">Offer Acceptance Ratio</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#16A34A]">{s.offerAcceptanceRatio}%</p>
          </div>
          <div className="pp-card border-l-4 border-l-[#F59E0B] p-4">
            <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Clock className="h-3.5 w-3.5" /> Avg. Time to Hire</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#D97706]">
              {s.avgTimeToHire > 0 ? `${s.avgTimeToHire} days` : "—"}
            </p>
          </div>
        </div>
      )}

      {/* 14 Unified Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {kpis.map((k) => (
          <MetricCard
            key={k.label}
            label={k.label}
            value={k.value}
            icon={k.icon}
            accentClass={k.accent}
            onClick={() => onNavigate(k.nav)}
          />
        ))}
      </div>

      {/* Charts Grid */}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Applications Over Time</CardTitle>
              <CardDescription className="text-xs">Monthly candidate inflow across the last 6 months</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.monthlyApplications}>
                  <defs>
                    <linearGradient id="ppAreaBlue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="month" fontSize={11} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#2563EB" strokeWidth={2.2} fill="url(#ppAreaBlue)" />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recruitment Funnel</CardTitle>
              <CardDescription className="text-xs">Stage progression from application to joining</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.funnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis type="number" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" fontSize={11} width={76} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#06B6D4" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Job-Wise Applications</CardTitle>
              <CardDescription className="text-xs">Top active & recent openings by applicant volume</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.positionWise}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="position" fontSize={10} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 14)}…` : v)} />
                  <YAxis fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1E3A8A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Candidate Source Distribution</CardTitle>
              <CardDescription className="text-xs">Channel breakdown across active pipelines</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.charts.sourceWise} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={50} outerRadius={82} paddingAngle={2}>
                    {data.charts.sourceWise.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Operational Widgets: Upcoming Interviews, Upcoming Assessments, Recent Applications */}
      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="pp-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Upcoming Interviews</CardTitle>
                <CardDescription className="text-xs">Next scheduled panels &amp; Meet links</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs text-primary" onClick={() => onNavigate({ view: "interviews" })}>
                View all
              </Button>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {!data.upcomingInterviews || data.upcomingInterviews.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No upcoming interviews scheduled.</p>
              ) : (
                data.upcomingInterviews.map((iv) => (
                  <div key={iv.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: iv.candidateId })}
                        className="truncate font-semibold hover:text-primary hover:underline text-left block"
                      >
                        {iv.candidate}
                      </button>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {iv.roundName} · {iv.date} {iv.time} · {iv.interviewer}
                      </p>
                    </div>
                    {iv.meetingLink ? (
                      <a
                        href={iv.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[10px] font-medium text-[#2563EB] hover:bg-blue-100"
                      >
                        Meet <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : (
                      <Badge variant="outline" className="text-[10px] shrink-0">{iv.interviewType}</Badge>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Upcoming Assessments</CardTitle>
                <CardDescription className="text-xs">Assigned timed virtual evaluations</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs text-primary" onClick={() => onNavigate({ view: "assessments" })}>
                Open
              </Button>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {!data.upcomingAssessments || data.upcomingAssessments.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No active or upcoming assessments.</p>
              ) : (
                data.upcomingAssessments.map((asmt) => (
                  <div key={asmt.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{asmt.candidate}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {asmt.templateName} · {asmt.durationMinutes} min
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 border-violet-200 bg-violet-50 text-[10px] text-violet-700">
                      {asmt.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Recent Applications</CardTitle>
                <CardDescription className="text-xs">Latest candidates entering funnel</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="h-7 text-xs text-primary" onClick={() => onNavigate({ view: "applications" })}>
                All apps
              </Button>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {!data.recentApplications || data.recentApplications.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No applications recorded yet.</p>
              ) : (
                data.recentApplications.map((app) => (
                  <div key={app.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: app.candidateId })}
                        className="truncate font-semibold hover:text-primary hover:underline text-left block"
                      >
                        {app.candidate}
                      </button>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {app.job} · {app.source}
                      </p>
                    </div>
                    <Badge variant="outline" className={`shrink-0 text-[10px] ${STAGE_STYLES[app.stage] || ""}`}>
                      {app.stage}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recruiter Performance + Recent Pipeline Activity */}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recruiter-Wise Performance</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs">
                <thead className="border-y bg-muted/40 text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Recruiter</th>
                    <th className="px-3 py-2 font-medium">Jobs</th>
                    <th className="px-3 py-2 font-medium">Applications</th>
                    <th className="px-4 py-2 font-medium">Hires</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.charts.recruiterPerformance.length === 0 ? (
                    <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No recruiter activity yet.</td></tr>
                  ) : (
                    data.charts.recruiterPerformance.map((r) => (
                      <tr key={r.recruiter} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-2 font-medium">{r.recruiter}</td>
                        <td className="px-3 py-2 tabular-nums">{r.jobs}</td>
                        <td className="px-3 py-2 tabular-nums">{r.applications}</td>
                        <td className="px-4 py-2 font-semibold text-[#16A34A] tabular-nums">{r.hires}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="pp-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Recent Pipeline Activity</CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {data.recentActivity.length === 0 ? (
                <p className="p-4 text-xs text-muted-foreground">No pipeline movements yet.</p>
              ) : (
                data.recentActivity.slice(0, 7).map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {a.candidate} <span className="font-normal text-muted-foreground">· {a.job}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {a.previousStage ? `${a.previousStage} → ` : ""}
                        <span className="font-medium text-foreground">{a.newStage}</span>
                        {a.changedByName ? ` · by ${a.changedByName}` : ""}
                      </p>
                    </div>
                    <Badge variant="outline" className={`shrink-0 text-[10px] ${STAGE_STYLES[a.newStage] || ""}`}>
                      {a.newStage}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </MotionPage>
  );
}
