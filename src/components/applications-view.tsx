"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Kanban, List, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { PipelineSkeleton, TableSkeleton } from "@/components/design/skeletons";
import { apiClient, Application } from "@/lib/client";
import { CANDIDATE_SOURCES, STAGE_STYLES, statusForStage } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function ApplicationsView({
  onNavigate,
  defaultMode = "kanban",
}: {
  onNavigate: (nav: NavState) => void;
  defaultMode?: "kanban" | "table";
  focusApplicationId?: string;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"kanban" | "table">(defaultMode);
  const [jobFilter, setJobFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active_open");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [q, setQ] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [candQuery, setCandQuery] = useState("");
  const [debouncedCandQuery, setDebouncedCandQuery] = useState("");
  const [newCand, setNewCand] = useState("");
  const [newJob, setNewJob] = useState("");
  const [creatingApp, setCreatingApp] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedCandQuery(candQuery.trim()), candQuery ? 220 : 0);
    return () => clearTimeout(t);
  }, [candQuery]);

  // Cached compact pipeline apps (1 DB query, 0ms instant revisit, background refresh only when stale/invalidated)
  const {
    data: apps = [],
    isLoading: appsLoading,
    isError: appsIsError,
    error: appsError,
    refetch: refetchApps,
  } = useQuery({
    queryKey: ["applications", "compact"],
    queryFn: () => apiClient.listApplications({ compact: true }),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  // Cached organisation pipeline stages & jobs (reused across modules)
  const { data: stages = [], isLoading: stagesLoading } = useQuery({
    queryKey: ["pipeline-stages"],
    queryFn: () => apiClient.listPipelineStages(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ["jobs"],
    queryFn: () => apiClient.listJobs(),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  // Lazy-loaded ONLY when "Add Application" dialog is opened (zero candidates query on Pipeline tab mount!)
  const { data: pickerPage } = useQuery({
    queryKey: ["candidates-picker", debouncedCandQuery],
    queryFn: () =>
      apiClient.listCandidatesPage({
        q: debouncedCandQuery || undefined,
        page: 1,
        pageSize: 40,
      }),
    enabled: addOpen,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const candidates = pickerPage?.items ?? [];

  const loading = (appsLoading || stagesLoading) && apps.length === 0 && stages.length === 0;
  const loadError = appsIsError ? (appsError instanceof Error ? appsError.message : "Failed to load pipeline") : null;

  function prefetchCandidate(candidateId: string) {
    void queryClient.prefetchQuery({
      queryKey: ["candidate-detail", candidateId],
      queryFn: () => apiClient.getCandidate(candidateId),
      staleTime: 60_000,
    });
  }

  async function move(appId: string, stage: string) {
    const prev = queryClient.getQueryData<Application[]>(["applications", "compact"]);
    const targetApp = prev?.find((a) => a.id === appId);
    const nextStatus = statusForStage(stage);

    // 0ms optimistic Kanban/table update inside React Query cache
    queryClient.setQueryData<Application[]>(["applications", "compact"], (cur) =>
      (cur || []).map((a) => (a.id === appId ? { ...a, stage, status: nextStatus } : a))
    );

    try {
      await apiClient.moveApplication(appId, stage);
      toast.success(`Moved to ${stage}`);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if (targetApp?.candidateId) {
        void queryClient.invalidateQueries({ queryKey: ["candidate-detail", targetApp.candidateId] });
      }
      if (stage === "Joining Formalities" || stage === "Joined") {
        void queryClient.invalidateQueries({ queryKey: ["applications", "compact"] });
      }
    } catch (err) {
      if (prev) queryClient.setQueryData(["applications", "compact"], prev);
      toast.error(err instanceof Error ? err.message : "Could not move stage");
    }
  }

  const terminalNames = useMemo(() => new Set(stages.filter((s) => s.isTerminal).map((s) => s.name)), [stages]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return apps.filter((a) => {
      if (jobFilter !== "all" && a.jobId !== jobFilter) return false;
      if (statusFilter === "active_open" && terminalNames.has(a.stage)) return false;
      if (statusFilter !== "all" && statusFilter !== "active_open" && a.status !== statusFilter) return false;
      if (sourceFilter !== "all" && a.source !== sourceFilter) return false;
      if (stageFilter !== "all" && a.stage !== stageFilter) return false;
      if (needle) {
        if (
          !(a.candidate?.name || "").toLowerCase().includes(needle) &&
          !(a.job?.title || "").toLowerCase().includes(needle) &&
          !a.stage.toLowerCase().includes(needle)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [apps, jobFilter, statusFilter, sourceFilter, stageFilter, q, terminalNames]);

  const resetPipeFilters = () => {
    setQ("");
    setJobFilter("all");
    setStatusFilter("active_open");
    setSourceFilter("all");
    setStageFilter("all");
  };

  return (
    <MotionPage className="space-y-4">
      <PageHeader
        title={mode === "kanban" ? "Recruitment Pipeline" : "Applications"}
        description={`Showing ${filtered.length} of ${apps.length} applications${statusFilter === "active_open" ? " (default: Active in-progress)" : ""}.`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetchApps()} title="Refresh pipeline">
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
            <div className="flex rounded-lg border bg-muted/40 p-0.5">
              <Button size="sm" variant={mode === "kanban" ? "default" : "ghost"} className="h-7 px-2.5 text-xs" onClick={() => setMode("kanban")}>
                <Kanban className="mr-1 h-3.5 w-3.5" /> Kanban
              </Button>
              <Button size="sm" variant={mode === "table" ? "default" : "ghost"} className="h-7 px-2.5 text-xs" onClick={() => setMode("table")}>
                <List className="mr-1 h-3.5 w-3.5" /> Table
              </Button>
            </div>
            <Button size="sm" className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Application
            </Button>
          </>
        }
      />

      <FilterBar className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input data-search="true" placeholder="Search candidate, job, or stage… (/)" value={q} onChange={(e) => setQ(e.target.value)} className="h-8 pl-8 text-xs" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Pipeline Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active_open">Active (In Progress)</SelectItem>
            <SelectItem value="all">All Applications</SelectItem>
            <SelectItem value="Selected">Selected</SelectItem>
            <SelectItem value="Offer Released">Offer Released</SelectItem>
            <SelectItem value="Offer Accepted">Offer Accepted</SelectItem>
            <SelectItem value="Joined">Joined</SelectItem>
            <SelectItem value="On Hold">On Hold</SelectItem>
            <SelectItem value="Rejected">Rejected</SelectItem>
            <SelectItem value="Withdrawn">Withdrawn</SelectItem>
          </SelectContent>
        </Select>
        <Select value={jobFilter} onValueChange={setJobFilter}>
          <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Filter by job" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Positions</SelectItem>
            {jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            {CANDIDATE_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        {mode === "table" && (
          <Select value={stageFilter} onValueChange={setStageFilter}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Stage" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Stages</SelectItem>
              {stages.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={resetPipeFilters}>Reset</Button>
      </FilterBar>

      {loading ? (
        mode === "kanban" ? <PipelineSkeleton /> : <TableSkeleton rows={7} cols={5} />
      ) : loadError && apps.length === 0 ? (
        <ErrorState title="Could not load pipeline applications" message={loadError} onRetry={() => void refetchApps()} />
      ) : mode === "kanban" ? (
        <div className="thin-scrollbar flex gap-3 overflow-x-auto pb-4">
          {stages.map((st) => {
            const colApps = filtered.filter((a) => a.stage === st.name);
            return (
              <div
                key={st.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId) {
                    void move(dragId, st.name);
                    setDragId(null);
                  }
                }}
                className="flex w-64 shrink-0 flex-col rounded-xl border bg-muted/30"
              >
                <div className="flex items-center justify-between border-b px-3 py-2">
                  <span className="truncate text-xs font-semibold">{st.name}</span>
                  <Badge variant="secondary" className="text-[10px] tabular-nums">{colApps.length}</Badge>
                </div>
                <div className="thin-scrollbar max-h-[60vh] space-y-2 overflow-y-auto p-2">
                  {colApps.map((a) => (
                    <div
                      key={a.id}
                      draggable
                      onDragStart={() => setDragId(a.id)}
                      onMouseEnter={() => prefetchCandidate(a.candidateId)}
                      className="rounded-lg border bg-card p-2.5 shadow-xs transition-colors hover:border-primary/40"
                    >
                      <button
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: a.candidateId })}
                        className="block truncate text-left text-xs font-semibold hover:text-primary hover:underline"
                      >
                        {a.candidate?.name}
                      </button>
                      <p className="truncate text-[11px] text-muted-foreground">{a.job?.title}</p>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <Badge variant="outline" className="text-[9px]">{a.source}</Badge>
                        <Select value={a.stage} onValueChange={(v) => void move(a.id, v)}>
                          <SelectTrigger className="h-6 w-28 text-[10px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {stages.map((s) => <SelectItem key={s.id} value={s.name} className="text-xs">{s.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  ))}
                  {colApps.length === 0 && (
                    <p className="py-4 text-center text-[10px] text-muted-foreground/70">Drop here</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={List}
          title="No applications match your filters"
          description="Try clearing search keywords or add a candidate to a job position."
          action={<Button size="sm" variant="outline" onClick={resetPipeFilters}>Reset Filters</Button>}
        />
      ) : (
        <Card className="pp-card overflow-hidden">
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Candidate</th>
                  <th className="px-3 py-2.5 font-medium">Position</th>
                  <th className="px-3 py-2.5 font-medium">Source</th>
                  <th className="px-3 py-2.5 font-medium">Applied</th>
                  <th className="px-4 py-2.5 font-medium">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/30" onMouseEnter={() => prefetchCandidate(a.candidateId)}>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => onNavigate({ view: "candidate-detail", candidateId: a.candidateId })}
                        className="font-medium hover:text-primary hover:underline text-left"
                      >
                        {a.candidate?.name}
                      </button>
                      <div className="text-[11px] text-muted-foreground">{a.candidate?.email}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{a.job?.title}</td>
                    <td className="px-3 py-2.5"><Badge variant="outline" className="text-[10px]">{a.source}</Badge></td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{new Date(a.appliedAt).toLocaleDateString()}</td>
                    <td className="px-4 py-2.5">
                      <Select value={a.stage} onValueChange={(v) => void move(a.id, v)}>
                        <SelectTrigger className={`h-7 w-48 text-xs ${STAGE_STYLES[a.stage] || ""}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{stages.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Candidate to Job Position</DialogTitle></DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={candQuery}
                onChange={(e) => setCandQuery(e.target.value)}
                placeholder="Search candidate by name, email or code…"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select value={newCand} onValueChange={setNewCand}>
              <SelectTrigger><SelectValue placeholder="Select candidate" /></SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name} ({c.email})</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={newJob} onValueChange={setNewJob}>
              <SelectTrigger><SelectValue placeholder="Select job opening" /></SelectTrigger>
              <SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title} ({j.jobCode})</SelectItem>)}</SelectContent>
            </Select>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button
                disabled={creatingApp || !newCand || !newJob}
                onClick={async () => {
                  setCreatingApp(true);
                  try {
                    const created = await apiClient.createApplication(newCand, newJob);
                    queryClient.setQueryData<Application[]>(["applications", "compact"], (cur) => [created, ...(cur || [])]);
                    void queryClient.invalidateQueries({ queryKey: ["applications"] });
                    void queryClient.invalidateQueries({ queryKey: ["candidates"] });
                    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                    toast.success("Application created");
                    setAddOpen(false);
                    setNewCand("");
                    setNewJob("");
                    setCandQuery("");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed");
                  } finally {
                    setCreatingApp(false);
                  }
                }}
              >
                {creatingApp ? "Creating…" : "Create Application"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}
