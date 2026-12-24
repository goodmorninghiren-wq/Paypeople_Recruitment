"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Briefcase, MapPin, Plus, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { ProfileSkeleton, TableSkeleton } from "@/components/design/skeletons";
import { apiClient, Job, JobDetail, OrgUser } from "@/lib/client";
import {
  APPROVAL_STATUSES,
  EMPLOYMENT_TYPES,
  JOB_PRIORITIES,
  JOB_STATUSES,
  JOB_STATUS_STYLES,
  PRIORITY_STYLES,
  STAGE_STYLES,
  WORK_MODES,
} from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

const EMPTY_JOB = {
  title: "", jobCode: "", department: "Audit & Assurance", designation: "", vacancies: 1,
  employmentType: "Full-time", location: "", workMode: "Hybrid", qualification: "",
  experience: "", skills: "", description: "", salary: "", hiringManager: "",
  assignedRecruiterId: "", openingDate: "", closingDate: "", priority: "Medium",
  approvalStatus: "Approved", status: "Open", recruitmentCost: 0,
};

export function JobsView({ onNavigate, quickCreate }: { onNavigate: (nav: NavState) => void; quickCreate?: boolean }) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("Open");
  const [deptFilter, setDeptFilter] = useState("all");
  const [workModeFilter, setWorkModeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [empTypeFilter, setEmpTypeFilter] = useState("all");
  const [open, setOpen] = useState(Boolean(quickCreate));
  const [form, setForm] = useState(EMPTY_JOB);
  const [saving, setSaving] = useState(false);

  const jobsQuery = useQuery<Job[]>({
    queryKey: ["jobs", "org"],
    queryFn: () => apiClient.listJobs(),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });
  // Lazy-load team users only when creating a job requisition
  const usersQuery = useQuery<OrgUser[]>({
    queryKey: ["org-users"],
    queryFn: () => apiClient.listUsers(),
    enabled: open,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  const jobs = jobsQuery.data ?? [];
  const users = usersQuery.data ?? [];
  const loading = jobsQuery.isLoading;
  const loadError = jobsQuery.isError ? (jobsQuery.error instanceof Error ? jobsQuery.error.message : "Failed to load job openings") : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiClient.createJob(form);
      queryClient.setQueryData<Job[]>(["jobs", "org"], (prev) => (prev ? [created, ...prev] : [created]));
      toast.success("Job requisition created");
      setOpen(false);
      setForm(EMPTY_JOB);
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create job");
    } finally {
      setSaving(false);
    }
  }

  const departments = [...new Set(jobs.map((j) => j.department).filter(Boolean))].sort();
  const filtered = jobs.filter((j) => {
    if (statusFilter !== "all" && j.status !== statusFilter) return false;
    if (deptFilter !== "all" && j.department !== deptFilter) return false;
    if (workModeFilter !== "all" && j.workMode !== workModeFilter) return false;
    if (priorityFilter !== "all" && j.priority !== priorityFilter) return false;
    if (empTypeFilter !== "all" && j.employmentType !== empTypeFilter) return false;
    if (q.trim()) {
      const needle = q.toLowerCase();
      if (
        !j.title.toLowerCase().includes(needle) &&
        !j.jobCode.toLowerCase().includes(needle) &&
        !j.department.toLowerCase().includes(needle) &&
        !j.location.toLowerCase().includes(needle)
      ) return false;
    }
    return true;
  });

  const resetJobFilters = () => {
    setQ("");
    setStatusFilter("Open");
    setDeptFilter("all");
    setWorkModeFilter("all");
    setPriorityFilter("all");
    setEmpTypeFilter("all");
  };

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Job Openings"
        description={`Showing ${filtered.length} of ${jobs.length} requisitions${statusFilter === "Open" ? " (default: Open)" : ""}.`}
        actions={
          <Button className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> New Job Opening
          </Button>
        }
      />

      <FilterBar className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input data-search="true" placeholder="Search title, code, location… (/)" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8 text-xs" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {JOB_STATUSES.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={deptFilter} onValueChange={setDeptFilter}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Department" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={workModeFilter} onValueChange={setWorkModeFilter}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue placeholder="Mode" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Modes</SelectItem>
              {WORK_MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue placeholder="Priority" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priorities</SelectItem>
              {JOB_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={empTypeFilter} onValueChange={setEmpTypeFilter}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {EMPLOYMENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={resetJobFilters}>Reset</Button>
      </FilterBar>

      {loading && jobs.length === 0 ? (
        <TableSkeleton rows={6} cols={9} />
      ) : loadError && jobs.length === 0 ? (
        <ErrorState title="Could not load job openings" message={loadError} onRetry={() => jobsQuery.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No job openings match your filters"
          description="Create a new job requisition or reset filters to view closed/draft openings."
          action={
            <Button size="sm" variant="outline" onClick={resetJobFilters}>Reset Filters</Button>
          }
        />
      ) : (
      <Card className="pp-card overflow-hidden">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Code</th>
                <th className="px-4 py-2.5 font-medium">Position</th>
                <th className="px-3 py-2.5 font-medium">Department</th>
                <th className="px-3 py-2.5 font-medium">Location / Mode</th>
                <th className="px-3 py-2.5 font-medium">Vacancies</th>
                <th className="px-3 py-2.5 font-medium">Priority</th>
                <th className="px-3 py-2.5 font-medium">Recruiter</th>
                <th className="px-3 py-2.5 font-medium">Applicants</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((j) => (
                  <tr
                    key={j.id}
                    tabIndex={0}
                    onMouseEnter={() => {
                      void queryClient.prefetchQuery({
                        queryKey: ["job-detail", j.id],
                        queryFn: () => apiClient.getJob(j.id),
                        staleTime: 2 * 60_000,
                      });
                    }}
                    onClick={() => onNavigate({ view: "job-detail", jobId: j.id })}
                    onKeyDown={(e) => e.key === "Enter" && onNavigate({ view: "job-detail", jobId: j.id })}
                    className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{j.jobCode || "—"}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{j.title}</div>
                      <div className="text-[11px] text-muted-foreground">{j.employmentType} · {j.experience || "Any exp."}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{j.department || "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <div>{j.location || "—"}</div>
                      <div className="text-[11px] text-muted-foreground">{j.workMode}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums text-xs font-medium">{j.vacancies}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className={`text-[10px] ${PRIORITY_STYLES[j.priority] || ""}`}>{j.priority}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{j.assignedRecruiter?.name || "—"}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums text-xs font-semibold">{j._count?.applications ?? 0}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline" className={`text-[10px] ${JOB_STATUS_STYLES[j.status] || ""}`}>{j.status}</Badge>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Briefcase className="h-4 w-4 text-primary" /> Create Job Requisition</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1">
              <Label>Job Title *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="space-y-1"><Label>Job Code</Label><Input placeholder="Auto-generated" value={form.jobCode} onChange={(e) => setForm({ ...form, jobCode: e.target.value })} /></div>
            <div className="space-y-1"><Label>Department</Label><Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
            <div className="space-y-1"><Label>Designation</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Vacancies</Label><Input type="number" min={1} value={form.vacancies} onChange={(e) => setForm({ ...form, vacancies: Number(e.target.value) })} /></div>
            <div className="space-y-1">
              <Label>Employment Type</Label>
              <Select value={form.employmentType} onValueChange={(v) => setForm({ ...form, employmentType: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{EMPLOYMENT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Work Mode</Label>
              <Select value={form.workMode} onValueChange={(v) => setForm({ ...form, workMode: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{WORK_MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1"><Label>Salary / Stipend Range</Label><Input placeholder="e.g. ₹8L - ₹14L or ₹15k/mo" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Qualification</Label><Input placeholder="e.g. Qualified CA / CA Inter / B.Com" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} /></div>
            <div className="space-y-1"><Label>Experience</Label><Input placeholder="e.g. 3-5 years" value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} /></div>
            <div className="space-y-1"><Label>Hiring Manager</Label><Input value={form.hiringManager} onChange={(e) => setForm({ ...form, hiringManager: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Assigned Recruiter</Label>
              <Select value={form.assignedRecruiterId || "me"} onValueChange={(v) => setForm({ ...form, assignedRecruiterId: v === "me" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Assign recruiter" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="me">Default (Me)</SelectItem>
                  {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.role.replace(/_/g, " ")})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Opening Date</Label><Input type="date" value={form.openingDate} onChange={(e) => setForm({ ...form, openingDate: e.target.value })} /></div>
            <div className="space-y-1"><Label>Closing Date</Label><Input type="date" value={form.closingDate} onChange={(e) => setForm({ ...form, closingDate: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{JOB_PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{JOB_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Approval Status</Label>
              <Select value={form.approvalStatus} onValueChange={(v) => setForm({ ...form, approvalStatus: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{APPROVAL_STATUSES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Recruitment Budget / Cost</Label><Input type="number" min={0} value={form.recruitmentCost} onChange={(e) => setForm({ ...form, recruitmentCost: Number(e.target.value) })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Required Skills (comma-separated)</Label><Input placeholder="e.g. Statutory Audit, Ind AS, GST, Tally Prime, Form 3CD" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Job Description</Label><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Create Position"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}

export function JobDetailView({ jobId, onNavigate }: { jobId: string; onNavigate: (nav: NavState) => void }) {
  const queryClient = useQueryClient();
  const { data: job, isLoading, isError, error, refetch } = useQuery<JobDetail>({
    queryKey: ["job-detail", jobId],
    queryFn: () => apiClient.getJob(jobId),
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  if (isLoading && !job) return <ProfileSkeleton />;
  if (isError && !job) {
    return (
      <MotionPage className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => onNavigate({ view: "jobs" })}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Jobs
        </Button>
        <ErrorState
          title="Could not load job requisition"
          message={error instanceof Error ? error.message : "Failed to load job details"}
          onRetry={() => refetch()}
        />
      </MotionPage>
    );
  }
  if (!job) return null;

  return (
    <MotionPage className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => onNavigate({ view: "jobs" })}><ArrowLeft className="h-4 w-4" /></Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold">{job.title}</h1>
              <Badge variant="outline" className={JOB_STATUS_STYLES[job.status] || ""}>{job.status}</Badge>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{job.jobCode}</span> · <span>{job.department}</span> · <MapPin className="h-3 w-3" /> {job.location} ({job.workMode}) · {job.vacancies} vacancy(s)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={job.status}
            onValueChange={async (status) => {
              const prev = job;
              queryClient.setQueryData<JobDetail>(["job-detail", jobId], (cur) => (cur ? { ...cur, status } : cur));
              queryClient.setQueryData<Job[]>(["jobs", "org"], (cur) => cur?.map((j) => (j.id === job.id ? { ...j, status } : j)));
              toast.success(`Status updated to ${status}`);
              try {
                await apiClient.updateJob(job.id, { status });
                void queryClient.invalidateQueries({ queryKey: ["job-detail", jobId] });
                void queryClient.invalidateQueries({ queryKey: ["jobs"] });
                void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
              } catch (err) {
                queryClient.setQueryData(["job-detail", jobId], prev);
                toast.error(err instanceof Error ? err.message : "Could not update status");
              }
            }}
          >
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{JOB_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={async () => {
              await apiClient.deleteJob(job.id);
              queryClient.setQueryData<Job[]>(["jobs", "org"], (cur) => cur?.filter((j) => j.id !== job.id));
              queryClient.removeQueries({ queryKey: ["job-detail", jobId] });
              void queryClient.invalidateQueries({ queryKey: ["jobs"] });
              void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
              toast.success("Job deleted");
              onNavigate({ view: "jobs" });
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-sm">Position Details</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="whitespace-pre-line text-muted-foreground">{job.description}</p>
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-3">
              <div><span className="text-muted-foreground">Designation</span><p className="font-medium">{job.designation || "—"}</p></div>
              <div><span className="text-muted-foreground">Experience</span><p className="font-medium">{job.experience || "—"}</p></div>
              <div><span className="text-muted-foreground">Salary Range</span><p className="font-medium">{job.salary || "—"}</p></div>
              <div><span className="text-muted-foreground">Qualification</span><p className="font-medium">{job.qualification || "—"}</p></div>
              <div><span className="text-muted-foreground">Hiring Manager</span><p className="font-medium">{job.hiringManager || "—"}</p></div>
              <div><span className="text-muted-foreground">Approval</span><p className="font-medium">{job.approvalStatus}</p></div>
            </div>
            {job.skills && (
              <div className="flex flex-wrap gap-1.5">
                {job.skills.split(",").map((sk) => <Badge key={sk} variant="secondary" className="text-[11px]">{sk.trim()}</Badge>)}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Users className="h-4 w-4" /> Applicants ({job.applications.length})</CardTitle></CardHeader>
          <CardContent className="divide-y p-0">
            {job.applications.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No applicants yet.</p>
            ) : (
              job.applications.map((a) => (
                <button
                  key={a.id}
                  onClick={() => onNavigate({ view: "candidate-detail", candidateId: a.candidateId })}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-muted/40"
                >
                  <div>
                    <p className="font-medium">{a.candidate.name}</p>
                    <p className="text-[11px] text-muted-foreground">{a.candidate.source} · {a.candidate.experience || "—"}</p>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${STAGE_STYLES[a.stage] || ""}`}>{a.stage}</Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </MotionPage>
  );
}
