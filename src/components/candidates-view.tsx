"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  GitMerge,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { ProfileSkeleton, TableSkeleton } from "@/components/design/skeletons";
import { ConfirmDialog } from "@/components/shared";
import { PaginationBar } from "@/components/pagination-bar";
import {
  apiClient,
  Candidate,
  CandidateDetail,
  Job,
  ResumeParseJob,
  SessionUser,
} from "@/lib/client";
import {
  CANDIDATE_SOURCES,
  DEFAULT_DOCUMENT_CATEGORIES,
  JOINING_STATUS_STYLES,
  OFFER_STATUS_STYLES,
  STAGE_STYLES,
  TRANSFER_STATUS_STYLES,
} from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

const EMPTY_CAND = {
  name: "", email: "", phone: "", altPhone: "", location: "", currentOrg: "", currentDesignation: "",
  totalExperience: "", relevantExperience: "", salary: "", expectedSalary: "", noticePeriod: "",
  education: "", university: "", graduationYear: "", skills: "", certifications: "",
  linkedinUrl: "", portfolioUrl: "", dateOfBirth: "", address: "", source: "Manual",
  notes: "", tags: "", resume: "", resumeName: "",
};

export function CandidatesView({ onNavigate, quickCreate }: { onNavigate: (nav: NavState) => void; quickCreate?: boolean }) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [source, setSource] = useState("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [expFilter, setExpFilter] = useState("all");
  const [resumeFilter, setResumeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [addOpen, setAddOpen] = useState(Boolean(quickCreate));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [duplicates, setDuplicates] = useState<{ reason: string; key: string; candidates: Candidate[] }[]>([]);
  const [parseJobs, setParseJobs] = useState<ResumeParseJob[]>([]);
  const [form, setForm] = useState(EMPTY_CAND);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);

  const queryParams = {
    q: debouncedQ || undefined,
    source: source === "all" ? undefined : source,
    location: locationFilter === "all" ? undefined : locationFilter,
    hasResume: resumeFilter === "all" ? undefined : resumeFilter,
    page,
    pageSize,
  };

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["candidates", queryParams],
    queryFn: () => apiClient.listCandidatesPage(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  const candidates = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const serverLocations = data?.locations ?? [];
  const loading = isLoading && !data;
  const loadError = isError ? (error instanceof Error ? error.message : "Failed to load candidates") : null;

  function refreshCandidates(force = false) {
    queryClient.invalidateQueries({ queryKey: ["candidates"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    if (force) void refetch();
  }

  function prefetchCandidate(id: string) {
    void queryClient.prefetchQuery({
      queryKey: ["candidate-detail", id],
      queryFn: () => apiClient.getCandidate(id),
      staleTime: 60_000,
    });
  }

  async function handleResumeParse(file?: File) {
    if (!file) return;
    setParsing(true);
    try {
      const res = await apiClient.parseResume(file);
      setForm((prev) => ({
        ...prev,
        resume: res.resume,
        resumeName: res.resumeName,
        name: res.parsed.name || prev.name,
        email: res.parsed.email || prev.email,
        phone: res.parsed.phone || prev.phone,
        skills: res.parsed.skills || prev.skills,
        totalExperience: res.parsed.totalExperience || res.parsed.experience || prev.totalExperience,
        education: res.parsed.education || prev.education,
        currentOrg: res.parsed.currentOrg || prev.currentOrg,
        currentDesignation: res.parsed.currentDesignation || prev.currentDesignation,
        certifications: res.parsed.certifications || prev.certifications,
      }));
      toast.success("Resume parsed — please verify extracted details before saving.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not parse resume");
    } finally {
      setParsing(false);
    }
  }

  async function saveCandidate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const c = await apiClient.createCandidate(form);
      toast.success("Candidate saved");
      setAddOpen(false);
      setForm(EMPTY_CAND);
      refreshCandidates(true);
      onNavigate({ view: "candidate-detail", candidateId: c.id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save candidate");
    } finally {
      setSaving(false);
    }
  }

  async function openDuplicates() {
    setDupOpen(true);
    setDuplicates(await apiClient.listDuplicates());
  }

  async function openBulk() {
    setBulkOpen(true);
    setParseJobs(await apiClient.listParseJobs());
  }

  const locations = serverLocations.length > 0 ? serverLocations : [...new Set(candidates.map((c) => c.location).filter(Boolean))].sort();
  const parseYears = (s: string) => {
    const m = s.match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : -1;
  };
  // Search, source, location & resume are filtered server-side for 1,000+ scale.
  // Experience range refines the loaded page cleanly when selected.
  const filtered = expFilter === "all"
    ? candidates
    : candidates.filter((c) => {
        const y = parseYears(c.totalExperience || c.experience || "");
        if (expFilter === "0-2") return y >= 0 && y <= 2;
        if (expFilter === "2-5") return y > 2 && y <= 5;
        if (expFilter === "5+") return y > 5;
        return true;
      });

  const resetCandFilters = () => {
    setQ("");
    setSource("all");
    setLocationFilter("all");
    setExpFilter("all");
    setResumeFilter("all");
    setPage(1);
  };

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Candidates"
        description={`${total.toLocaleString()} total candidates · Server-paginated · AI resume parsing, bulk import & merge.`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => refetch()} title="Refresh candidate list">
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={openDuplicates}><GitMerge className="mr-1.5 h-3.5 w-3.5" /> Duplicates</Button>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}><FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> CSV Import</Button>
            <Button variant="outline" size="sm" onClick={openBulk}><FileUp className="mr-1.5 h-3.5 w-3.5" /> Bulk Resumes</Button>
            <Button size="sm" className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => setAddOpen(true)}><Plus className="mr-1.5 h-3.5 w-3.5" /> Add Candidate</Button>
          </>
        }
      />

      <FilterBar className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input data-search="true" placeholder="Search name, email, phone, skills… (/)" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} className="h-8 pl-8 text-xs" />
          </div>
          <Select value={source} onValueChange={(v) => { setSource(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              {CANDIDATE_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={locationFilter} onValueChange={(v) => { setLocationFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Location" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Locations</SelectItem>
              {locations.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={expFilter} onValueChange={setExpFilter}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue placeholder="Experience" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any Experience</SelectItem>
              <SelectItem value="0-2">0–2 years</SelectItem>
              <SelectItem value="2-5">2–5 years</SelectItem>
              <SelectItem value="5+">5+ years</SelectItem>
            </SelectContent>
          </Select>
          <Select value={resumeFilter} onValueChange={(v) => { setResumeFilter(v); setPage(1); }}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue placeholder="Resume" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Profiles</SelectItem>
              <SelectItem value="with">With Resume</SelectItem>
              <SelectItem value="without">No Resume</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={resetCandFilters}>Reset</Button>
      </FilterBar>

      {loading && candidates.length === 0 ? (
        <TableSkeleton rows={8} cols={7} />
      ) : loadError && candidates.length === 0 ? (
        <ErrorState title="Could not load candidates" message={loadError} onRetry={() => refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No candidates match your filters"
          description="Try clearing search keywords or add a new candidate profile."
          action={<Button size="sm" variant="outline" onClick={resetCandFilters}>Reset Filters</Button>}
        />
      ) : (
      <Card className="pp-card overflow-hidden">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Candidate</th>
                <th className="px-3 py-2.5 font-medium">Current Role</th>
                <th className="px-3 py-2.5 font-medium">Experience</th>
                <th className="px-3 py-2.5 font-medium">Skills</th>
                <th className="px-3 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">Applications</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((c) => (
                  <tr
                    key={c.id}
                    tabIndex={0}
                    onMouseEnter={() => prefetchCandidate(c.id)}
                    onFocus={() => prefetchCandidate(c.id)}
                    onClick={() => onNavigate({ view: "candidate-detail", candidateId: c.id })}
                    onKeyDown={(e) => e.key === "Enter" && onNavigate({ view: "candidate-detail", candidateId: c.id })}
                    className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{c.candidateCode || "—"}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-bold text-[#1E3A8A] dark:bg-blue-950/60 dark:text-blue-300">
                          {c.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <div className="font-medium">{c.name}</div>
                          <div className="text-[11px] text-muted-foreground">{c.email} · {c.location || "—"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">{c.currentDesignation || "—"}{c.currentOrg ? ` @ ${c.currentOrg}` : ""}</td>
                    <td className="px-3 py-2.5 text-xs">{c.totalExperience || c.experience || "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {c.skills.split(",").filter(Boolean).slice(0, 3).map((sk) => (
                          <Badge key={sk} variant="secondary" className="text-[10px]">{sk.trim()}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge variant="outline" className="text-[10px]">{c.source}</Badge></td>
                    <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-xs">{c._count?.applications ?? 0}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <PaginationBar
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            onPageSizeChange={(sz) => { setPageSize(sz); setPage(1); }}
            label="candidates"
          />
        </CardContent>
      </Card>
      )}

      {/* Add Candidate + Resume Parser Verification */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Add Candidate / Parse Resume</DialogTitle>
            <DialogDescription>Upload a PDF, DOC, or DOCX to auto-extract fields for human verification.</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-dashed bg-muted/30 p-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-medium">{parsing ? "Extracting resume fields…" : form.resumeName ? `Parsed: ${form.resumeName}` : "Upload Resume (PDF / DOC / DOCX)"}</p>
                <p className="text-muted-foreground">AI-ready extraction assists recruiters — verify all fields below before saving.</p>
              </div>
              <Button type="button" size="sm" variant="secondary" asChild>
                <span><Upload className="mr-1.5 h-3.5 w-3.5" /> Browse</span>
              </Button>
              <input type="file" accept=".pdf,.doc,.docx" className="sr-only" onChange={(e) => handleResumeParse(e.target.files?.[0])} />
            </label>
          </div>
          <form onSubmit={saveCandidate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Full Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-1"><Label>Mobile</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-1"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1"><Label>Current Organisation</Label><Input value={form.currentOrg} onChange={(e) => setForm({ ...form, currentOrg: e.target.value })} /></div>
            <div className="space-y-1"><Label>Current Designation</Label><Input value={form.currentDesignation} onChange={(e) => setForm({ ...form, currentDesignation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Total Experience</Label><Input value={form.totalExperience} onChange={(e) => setForm({ ...form, totalExperience: e.target.value })} /></div>
            <div className="space-y-1"><Label>Notice Period</Label><Input value={form.noticePeriod} onChange={(e) => setForm({ ...form, noticePeriod: e.target.value })} /></div>
            <div className="space-y-1"><Label>Current Salary</Label><Input value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Expected Salary</Label><Input value={form.expectedSalary} onChange={(e) => setForm({ ...form, expectedSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Highest Qualification</Label><Input value={form.education} onChange={(e) => setForm({ ...form, education: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CANDIDATE_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 space-y-1"><Label>Skills</Label><Input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Certifications</Label><Input value={form.certifications} onChange={(e) => setForm({ ...form, certifications: e.target.value })} /></div>
            <div className="space-y-1"><Label>Date of Birth (for joining transfer)</Label><Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
            <div className="space-y-1"><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Verify & Save Candidate"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Resume Processing Dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Bulk Resume Upload (Background Extraction)</DialogTitle>
            <DialogDescription>Upload multiple PDF/DOC/DOCX resumes. Parsing runs in the background with status tracking.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <label className="cursor-pointer">
              <Button asChild size="sm"><span><FileUp className="mr-1.5 h-3.5 w-3.5" /> Select Files</span></Button>
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx"
                className="sr-only"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (!files.length) return;
                  const res = await apiClient.bulkParseResumes(files);
                  toast.success(`Queued ${res.queued} resume(s) for background parsing`);
                  setTimeout(async () => setParseJobs(await apiClient.listParseJobs()), 800);
                }}
              />
            </label>
            <Button variant="outline" size="sm" onClick={async () => setParseJobs(await apiClient.listParseJobs())}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh Queue
            </Button>
          </div>
          <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {parseJobs.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">No background parse jobs yet.</p>
            ) : (
              parseJobs.map((pj) => {
                let parsedName = "";
                try { parsedName = JSON.parse(pj.extractedJson || "{}").name || ""; } catch {}
                return (
                  <div key={pj.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{pj.fileName}</p>
                      <p className="text-[11px] text-muted-foreground">{parsedName ? `Extracted: ${parsedName}` : pj.errorMessage || "Processing"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{pj.status}</Badge>
                      {pj.status === "Completed" && !pj.candidateId && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10px]"
                          onClick={async () => {
                            try {
                              const res = await apiClient.createCandidateFromParseJob(pj.id);
                              toast.success(`Created candidate: ${res.name || "Added"}`);
                              setParseJobs(await apiClient.listParseJobs());
                              refreshCandidates(true);
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Failed");
                            }
                          }}
                        >
                          + Add Candidate
                        </Button>
                      )}
                      {pj.candidateId && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px] text-primary"
                          onClick={() => {
                            setBulkOpen(false);
                            onNavigate({ view: "candidate-detail", candidateId: pj.candidateId! });
                          }}
                        >
                          View Profile →
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excel / CSV Candidate Import</DialogTitle>
            <DialogDescription>Import candidates in bulk with automatic email duplicate skipping.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <a href="/api/candidates/import" download>
              <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> Download CSV Template</Button>
            </a>
            <Input
              type="file"
              accept=".csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const res = await apiClient.importCandidatesCsv(file);
                  toast.success(`Imported ${res.imported}, skipped ${res.skippedDuplicates} duplicate(s)`);
                  setImportOpen(false);
                  refreshCandidates(true);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Import failed");
                }
              }}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Duplicate Detection & Merge */}
      <Dialog open={dupOpen} onOpenChange={setDupOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Duplicate Detection & Merge</DialogTitle>
            <DialogDescription>Finds matching emails or phone numbers within your organisation.</DialogDescription>
          </DialogHeader>
          {duplicates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No duplicate candidates detected.</p>
          ) : (
            <div className="space-y-3">
              {duplicates.map((g) => (
                <div key={`${g.reason}-${g.key}`} className="rounded-lg border p-3 text-xs">
                  <p className="mb-2 font-semibold">{g.reason}: {g.key}</p>
                  <div className="space-y-1.5">
                    {g.candidates.map((c) => <div key={c.id}>{c.name} ({c.candidateCode})</div>)}
                  </div>
                  {g.candidates.length >= 2 && (
                    <Button
                      size="sm"
                      className="mt-2"
                      onClick={async () => {
                        await apiClient.mergeCandidates(g.candidates[0].id, g.candidates[1].id);
                        toast.success(`Merged into ${g.candidates[0].name}`);
                        setDuplicates(await apiClient.listDuplicates());
                        refreshCandidates(true);
                      }}
                    >
                      <GitMerge className="mr-1.5 h-3.5 w-3.5" /> Merge into {g.candidates[0].name}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}

export function CandidateDetailView({
  candidateId,
  user,
  onNavigate,
}: {
  candidateId: string;
  user: SessionUser;
  onNavigate: (nav: NavState) => void;
}) {
  const queryClient = useQueryClient();
  const [applyJobId, setApplyJobId] = useState("");
  const [transferOpen, setTransferOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState("");
  const [mapped, setMapped] = useState<Record<string, string>>({});
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [transferBusy, setTransferBusy] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [customDocOpen, setCustomDocOpen] = useState(false);
  const [customDocName, setCustomDocName] = useState("");
  const [customDocRemarks, setCustomDocRemarks] = useState("");
  const [customDocFile, setCustomDocFile] = useState<File | null>(null);
  const [uploadingCat, setUploadingCat] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [editBusy, setEditBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const { data: cand, isLoading: candLoading, isError: candError, error: candErrObj, refetch: refetchCand } = useQuery({
    queryKey: ["candidate-detail", candidateId],
    queryFn: () => apiClient.getCandidate(candidateId),
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });

  const { data: jobs = [] } = useQuery({
    queryKey: ["jobs", "Open"],
    queryFn: () => apiClient.listJobs({ status: "Open" }),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });

  function setCand(updater: CandidateDetail | ((prev: CandidateDetail | undefined) => CandidateDetail | undefined)) {
    queryClient.setQueryData<CandidateDetail>(["candidate-detail", candidateId], (old) =>
      typeof updater === "function" ? updater(old) : updater
    );
  }

  function load() {
    void queryClient.invalidateQueries({ queryKey: ["candidate-detail", candidateId] });
    void queryClient.invalidateQueries({ queryKey: ["candidates"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  }

  if (candLoading && !cand) return <ProfileSkeleton />;
  if (candError && !cand) {
    return (
      <ErrorState
        title="Could not load candidate profile"
        message={candErrObj instanceof Error ? candErrObj.message : "Failed to fetch candidate"}
        onRetry={() => refetchCand()}
      />
    );
  }
  if (!cand) return <ProfileSkeleton />;

  const eligibleApp = cand.applications.find(
    (a) => a.joiningRecord || ["Offer Accepted", "Joining Formalities", "Joined"].includes(a.stage)
  );
  const canTransferRole = ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN"].includes(user.role);
  const canEditRole = user.role !== "INTERVIEWER";
  const canDeleteRole = ["SUPER_ADMIN", "ORG_ADMIN", "HR_ADMIN", "RECRUITMENT_MANAGER"].includes(user.role);

  function openEditDialog() {
    if (!cand) return;
    setEditForm({
      name: cand.name || "",
      email: cand.email || "",
      phone: cand.phone || "",
      altPhone: cand.altPhone || "",
      location: cand.location || "",
      currentOrg: cand.currentOrg || "",
      currentDesignation: cand.currentDesignation || "",
      totalExperience: cand.totalExperience || cand.experience || "",
      relevantExperience: cand.relevantExperience || "",
      salary: cand.salary || "",
      expectedSalary: cand.expectedSalary || "",
      noticePeriod: cand.noticePeriod || "",
      education: cand.education || "",
      university: cand.university || "",
      graduationYear: cand.graduationYear || "",
      skills: cand.skills || "",
      certifications: cand.certifications || "",
      linkedinUrl: cand.linkedinUrl || "",
      portfolioUrl: cand.portfolioUrl || "",
      dateOfBirth: cand.dateOfBirth || "",
      address: cand.address || "",
      source: cand.source || "Manual",
      tags: cand.tags || "",
      notes: cand.notes || "",
    });
    setEditOpen(true);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!cand) return;
    setEditBusy(true);
    try {
      await apiClient.updateCandidate(cand.id, editForm);
      setCand((prev) =>
        prev
          ? {
              ...prev,
              ...editForm,
              experience: editForm.totalExperience || prev.experience,
            }
          : prev
      );
      toast.success("Candidate profile updated");
      setEditOpen(false);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update candidate");
    } finally {
      setEditBusy(false);
    }
  }

  async function updateDocStatusInstant(docId: string, verificationStatus: "Verified" | "Rejected") {
    if (!cand) return;
    const prev = cand;
    setCand({
      ...cand,
      documents: cand.documents.map((doc) => (doc.id === docId ? { ...doc, verificationStatus } : doc)),
    });
    if (verificationStatus === "Verified") toast.success("Document verified");
    else toast.warning("Document marked rejected");
    try {
      await apiClient.updateDocument(docId, { verificationStatus });
    } catch (err) {
      setCand(prev);
      toast.error(err instanceof Error ? err.message : "Could not update document status");
    }
  }

  async function deleteDocInstant(docId: string) {
    if (!cand) return;
    const prev = cand;
    setCand({
      ...cand,
      documents: cand.documents.filter((doc) => doc.id !== docId),
    });
    toast.success("Document deleted");
    try {
      await apiClient.deleteDocument(docId);
    } catch (err) {
      setCand(prev);
      toast.error(err instanceof Error ? err.message : "Could not delete document");
    }
  }

  async function confirmDelete() {
    if (!cand) return;
    setDeleteBusy(true);
    try {
      await apiClient.deleteCandidate(cand.id);
      queryClient.removeQueries({ queryKey: ["candidate-detail", cand.id] });
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`Deleted candidate "${cand.name}"`);
      setDeleteOpen(false);
      onNavigate({ view: "candidates" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete candidate");
      setDeleteBusy(false);
    }
  }

  function openTransferDrawer(appId: string) {
    if (!cand) return;
    const app = cand.applications.find((a) => a.id === appId);
    setSelectedAppId(appId);
    setMapped({
      name: cand.name,
      email: cand.email,
      phone: cand.phone,
      dateOfBirth: cand.dateOfBirth,
      address: cand.address,
      department: app?.joiningRecord?.department || app?.job.department || "",
      designation: app?.joiningRecord?.offeredDesignation || app?.job.designation || app?.job.title || "",
      joiningDate: app?.joiningRecord?.confirmedJoiningDate || "",
      employmentType: app?.job.employmentType || "",
      location: app?.joiningRecord?.location || app?.job.location || "",
      reportingManager: app?.joiningRecord?.reportingManager || "",
    });
    setSelectedDocs(
      cand.documents
        .filter((d) => ["Signed Offer Acceptance", "Joining Documents", "Identity Documents"].includes(d.category))
        .map((d) => d.id)
    );
    setTransferOpen(true);
  }

  async function executeTransfer() {
    setTransferBusy(true);
    try {
      const res = await apiClient.transferToEms({
        applicationId: selectedAppId,
        mappedFields: mapped,
        selectedDocIds: selectedDocs,
      });
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.warning(res.message);
      }
      setTransferOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Transfer failed");
    } finally {
      setTransferBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => onNavigate({ view: "candidates" })}><ArrowLeft className="h-4 w-4" /></Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{cand.name}</h1>
              <Badge variant="outline" className="font-mono text-xs">{cand.candidateCode}</Badge>
              <Badge variant="secondary" className="text-xs">{cand.source}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {cand.email} · {cand.phone} · {cand.currentDesignation || "—"} {cand.currentOrg ? `@ ${cand.currentOrg}` : ""} · {cand.totalExperience || cand.experience || "—"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEditRole && (
            <Button variant="outline" size="sm" onClick={openEditDialog}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setEmailOpen(true)}><Mail className="mr-1.5 h-3.5 w-3.5" /> Email</Button>
          <a href={`/api/integrations/ems/export?candidateId=${cand.id}&format=xls`}>
            <Button variant="outline" size="sm"><Download className="mr-1.5 h-3.5 w-3.5" /> Export Excel</Button>
          </a>
          {eligibleApp && canTransferRole && (
            <Button size="sm" onClick={() => openTransferDrawer(eligibleApp.id)}>
              <Send className="mr-1.5 h-3.5 w-3.5" /> Transfer to Employee Management
            </Button>
          )}
          {canDeleteRole && (
            <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="applications">
        <TabsList>
          <TabsTrigger value="applications">Applications ({cand.applications.length})</TabsTrigger>
          <TabsTrigger value="profile">Profile Details</TabsTrigger>
          <TabsTrigger value="documents">Documents ({cand.documents.length})</TabsTrigger>
          <TabsTrigger value="transfers">EMS Transfers ({cand.employeeTransfers.length})</TabsTrigger>
          <TabsTrigger value="timeline">Timeline ({cand.activities.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="applications" className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 p-3">
              <Select value={applyJobId} onValueChange={setApplyJobId}>
                <SelectTrigger className="w-72 h-8 text-xs"><SelectValue placeholder="Apply candidate to another position…" /></SelectTrigger>
                <SelectContent>{jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title} ({j.jobCode})</SelectItem>)}</SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={!applyJobId}
                onClick={async () => {
                  try {
                    await apiClient.createApplication(cand.id, applyJobId);
                    toast.success("Candidate applied to position");
                    setApplyJobId("");
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed");
                  }
                }}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Application
              </Button>
            </CardContent>
          </Card>

          {cand.applications.map((app) => (
            <Card key={app.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">{app.job.title}</CardTitle>
                    <CardDescription className="text-xs">{app.job.department} · {app.job.location}</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={STAGE_STYLES[app.stage] || ""}>{app.stage}</Badge>
                    {app.joiningRecord && (
                      <Badge variant="outline" className={JOINING_STATUS_STYLES[app.joiningRecord.status] || ""}>
                        {app.joiningRecord.status}
                      </Badge>
                    )}
                    {canTransferRole && app.joiningRecord && (
                      <Button size="sm" variant="secondary" onClick={() => openTransferDrawer(app.id)}>
                        <Send className="mr-1 h-3 w-3" /> Transfer
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {app.offers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">Latest Offer:</span>
                    <Badge variant="outline" className={OFFER_STATUS_STYLES[app.offers[0].status] || ""}>
                      v{app.offers[0].version} · {app.offers[0].status}
                    </Badge>
                    <span>Comp: {app.offers[0].offeredCompensation}</span>
                  </div>
                )}
                {app.employeeTransfers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">EMS Status:</span>
                    <Badge variant="outline" className={TRANSFER_STATUS_STYLES[app.employeeTransfers[0].status] || ""}>
                      {app.employeeTransfers[0].status}
                    </Badge>
                    {app.employeeTransfers[0].externalEmployeeId && (
                      <span className="font-mono text-emerald-600">ID: {app.employeeTransfers[0].externalEmployeeId}</span>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="profile">
          <Card>
            <CardContent className="grid gap-3 p-4 text-xs sm:grid-cols-3">
              <div><span className="text-muted-foreground">Email</span><p className="font-medium">{cand.email || "—"}</p></div>
              <div><span className="text-muted-foreground">Phone</span><p className="font-medium">{cand.phone || "—"}</p></div>
              <div><span className="text-muted-foreground">Location</span><p className="font-medium">{cand.location || "—"}</p></div>
              <div><span className="text-muted-foreground">Current Salary</span><p className="font-medium">{cand.salary || "—"}</p></div>
              <div><span className="text-muted-foreground">Expected Salary</span><p className="font-medium">{cand.expectedSalary || "—"}</p></div>
              <div><span className="text-muted-foreground">Notice Period</span><p className="font-medium">{cand.noticePeriod || "—"}</p></div>
              <div><span className="text-muted-foreground">Education</span><p className="font-medium">{cand.education || "—"} {cand.university ? `(${cand.university})` : ""}</p></div>
              <div><span className="text-muted-foreground">Date of Birth</span><p className="font-medium">{cand.dateOfBirth || "—"}</p></div>
              <div><span className="text-muted-foreground">Address</span><p className="font-medium">{cand.address || "—"}</p></div>
              <div className="sm:col-span-3"><span className="text-muted-foreground">Skills</span><p className="font-medium">{cand.skills || "—"}</p></div>
              {cand.resume && (
                <div className="sm:col-span-3">
                  <a href={apiClient.resumeUrl(cand.resume)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    Download original resume ({cand.resumeName})
                  </a>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Candidate Documents</h3>
              <p className="text-xs text-muted-foreground">Upload standard recruitment documents or add any custom document by name.</p>
            </div>
            <Button size="sm" onClick={() => setCustomDocOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Other Document
            </Button>
          </div>

          <Card>
            <CardContent className="divide-y p-0">
              {DEFAULT_DOCUMENT_CATEGORIES.map((cat) => {
                const uploaded = cand.documents.filter((d) => d.category === cat.name);
                return (
                  <div key={cat.name} className="space-y-2 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-semibold">
                          <FileText className="h-3.5 w-3.5 text-primary" />
                          {cat.name}
                          {cat.isMandatory && <Badge variant="secondary" className="text-[9px]">Required</Badge>}
                          {uploaded.length > 0 && (
                            <Badge variant="outline" className="border-emerald-500/40 bg-emerald-50 text-[9px] text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                              {uploaded.length} uploaded
                            </Badge>
                          )}
                        </p>
                        <p className="pl-5 text-[11px] text-muted-foreground">{cat.description}</p>
                      </div>
                      <label className="cursor-pointer">
                        <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" asChild disabled={uploadingCat === cat.name}>
                          <span>
                            <Upload className="mr-1 h-3 w-3" />
                            {uploadingCat === cat.name ? "Uploading…" : uploaded.length > 0 ? "Upload New" : "Upload"}
                          </span>
                        </Button>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            setUploadingCat(cat.name);
                            try {
                              await apiClient.uploadDocument(cand.id, cat.name, f);
                              toast.success(`Uploaded ${cat.name}`);
                              load();
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Upload failed");
                            } finally {
                              setUploadingCat(null);
                              e.target.value = "";
                            }
                          }}
                        />
                      </label>
                    </div>

                    {uploaded.length > 0 && (
                      <div className="space-y-1.5 pl-5">
                        {uploaded.map((d) => (
                          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-1.5 text-xs">
                            <div className="min-w-0">
                              <span className="font-medium">{d.fileName}</span>
                              <span className="ml-2 text-[10px] text-muted-foreground">v{d.version} · {new Date(d.createdAt).toLocaleDateString()}</span>
                              {d.remarks && <p className="text-[10px] text-muted-foreground">{d.remarks}</p>}
                            </div>
                            <div className="flex items-center gap-1">
                              <Badge variant="outline" className="text-[10px]">{d.verificationStatus}</Badge>
                              <a href={apiClient.documentDownloadUrl(d.id)}>
                                <Button size="sm" variant="ghost" className="h-6 px-1.5" title="Download"><Download className="h-3.5 w-3.5" /></Button>
                              </a>
                              <Button
                                size="sm" variant="ghost" className="h-6 px-1.5 text-emerald-600" title="Verify"
                                onClick={() => updateDocStatusInstant(d.id, "Verified")}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm" variant="ghost" className="h-6 px-1.5 text-amber-600" title="Reject"
                                onClick={() => updateDocStatusInstant(d.id, "Rejected")}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm" variant="ghost" className="h-6 px-1.5 text-destructive" title="Delete"
                                onClick={() => deleteDocInstant(d.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Custom / Other Named Documents */}
          {(() => {
            const defaultNames = new Set<string>(DEFAULT_DOCUMENT_CATEGORIES.map((c) => c.name));
            const customDocs = cand.documents.filter((d) => !defaultNames.has(d.category));
            if (customDocs.length === 0) return null;
            return (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Additional Custom Documents ({customDocs.length})</CardTitle>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {customDocs.map((d) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold">{d.category}</p>
                        <p className="text-[11px] text-muted-foreground">{d.fileName} · v{d.version}{d.remarks ? ` · ${d.remarks}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className="text-[10px]">{d.verificationStatus}</Badge>
                        <a href={apiClient.documentDownloadUrl(d.id)}>
                          <Button size="sm" variant="ghost" className="h-6 px-1.5" title="Download"><Download className="h-3.5 w-3.5" /></Button>
                        </a>
                        <Button
                          size="sm" variant="ghost" className="h-6 px-1.5 text-emerald-600" title="Verify"
                          onClick={() => updateDocStatusInstant(d.id, "Verified")}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm" variant="ghost" className="h-6 px-1.5 text-destructive" title="Delete"
                          onClick={() => deleteDocInstant(d.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })()}

          <Dialog open={customDocOpen} onOpenChange={setCustomDocOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Other Document</DialogTitle>
                <DialogDescription>Give this document a custom name and upload the file (PDF, DOC, DOCX, or Image).</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Document Name *</Label>
                  <Input placeholder="e.g. ICAI Membership Certificate, PAN Card, Form 16" value={customDocName} onChange={(e) => setCustomDocName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>File *</Label>
                  <Input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt" onChange={(e) => setCustomDocFile(e.target.files?.[0] || null)} />
                </div>
                <div className="space-y-1">
                  <Label>Remarks (optional)</Label>
                  <Input placeholder="Any note or expiry info" value={customDocRemarks} onChange={(e) => setCustomDocRemarks(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="outline" onClick={() => setCustomDocOpen(false)}>Cancel</Button>
                  <Button
                    disabled={!customDocName.trim() || !customDocFile || uploadingCat === "custom"}
                    onClick={async () => {
                      if (!customDocFile) return;
                      setUploadingCat("custom");
                      try {
                        await apiClient.uploadDocument(cand.id, customDocName.trim(), customDocFile, customDocRemarks.trim());
                        toast.success(`Added "${customDocName.trim()}"`);
                        setCustomDocOpen(false);
                        setCustomDocName("");
                        setCustomDocRemarks("");
                        setCustomDocFile(null);
                        load();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Upload failed");
                      } finally {
                        setUploadingCat(null);
                      }
                    }}
                  >
                    {uploadingCat === "custom" ? "Uploading…" : "Save Document"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="transfers">
          <Card>
            <CardContent className="divide-y p-0">
              {cand.employeeTransfers.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground">No transfers attempted yet. Use Excel export when Employee Management API is not connected.</p>
              ) : (
                cand.employeeTransfers.map((tr) => (
                  <div key={tr.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div>
                      <Badge variant="outline" className={TRANSFER_STATUS_STYLES[tr.status] || ""}>{tr.status}</Badge>
                      <p className="mt-1 text-muted-foreground">{tr.errorMessage || `External ID: ${tr.externalEmployeeId || "—"} · Attempts: ${tr.attempts}`}</p>
                    </div>
                    {tr.status !== "Successfully Transferred" && canTransferRole && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const res = await apiClient.transferToEms({ retryTransferId: tr.id });
                          toast[res.ok ? "success" : "warning"](res.message);
                          load();
                        }}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timeline">
          <Card>
            <CardContent className="divide-y p-0">
              {cand.activities.map((act) => (
                <div key={act.id} className="px-4 py-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium">{act.title}</span>
                    <span className="text-[11px] text-muted-foreground">{new Date(act.createdAt).toLocaleString()}</span>
                  </div>
                  {act.description && <p className="text-muted-foreground">{act.description}</p>}
                  <p className="text-[10px] text-muted-foreground">by {act.actorName}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Candidate Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Pencil className="h-4 w-4 text-primary" /> Edit Candidate — {cand.name}</DialogTitle>
            <DialogDescription>Update candidate profile details, qualification, skills, and remarks.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Full Name *</Label><Input value={editForm.name || ""} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required /></div>
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={editForm.email || ""} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} /></div>
            <div className="space-y-1"><Label>Mobile</Label><Input value={editForm.phone || ""} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
            <div className="space-y-1"><Label>Alt Phone</Label><Input value={editForm.altPhone || ""} onChange={(e) => setEditForm({ ...editForm, altPhone: e.target.value })} /></div>
            <div className="space-y-1"><Label>Location</Label><Input value={editForm.location || ""} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Source</Label>
              <Select value={editForm.source || "Manual"} onValueChange={(v) => setEditForm({ ...editForm, source: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CANDIDATE_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Current Firm / Organisation</Label><Input value={editForm.currentOrg || ""} onChange={(e) => setEditForm({ ...editForm, currentOrg: e.target.value })} /></div>
            <div className="space-y-1"><Label>Current Designation</Label><Input value={editForm.currentDesignation || ""} onChange={(e) => setEditForm({ ...editForm, currentDesignation: e.target.value })} /></div>
            <div className="space-y-1"><Label>Total Experience</Label><Input value={editForm.totalExperience || ""} onChange={(e) => setEditForm({ ...editForm, totalExperience: e.target.value })} /></div>
            <div className="space-y-1"><Label>Relevant Experience</Label><Input value={editForm.relevantExperience || ""} onChange={(e) => setEditForm({ ...editForm, relevantExperience: e.target.value })} /></div>
            <div className="space-y-1"><Label>Current Salary</Label><Input value={editForm.salary || ""} onChange={(e) => setEditForm({ ...editForm, salary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Expected Salary</Label><Input value={editForm.expectedSalary || ""} onChange={(e) => setEditForm({ ...editForm, expectedSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Notice Period</Label><Input value={editForm.noticePeriod || ""} onChange={(e) => setEditForm({ ...editForm, noticePeriod: e.target.value })} /></div>
            <div className="space-y-1"><Label>Highest Qualification</Label><Input value={editForm.education || ""} onChange={(e) => setEditForm({ ...editForm, education: e.target.value })} /></div>
            <div className="space-y-1"><Label>University / Institute (e.g. ICAI)</Label><Input value={editForm.university || ""} onChange={(e) => setEditForm({ ...editForm, university: e.target.value })} /></div>
            <div className="space-y-1"><Label>Graduation / Passing Year</Label><Input value={editForm.graduationYear || ""} onChange={(e) => setEditForm({ ...editForm, graduationYear: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Skills (comma-separated)</Label><Input value={editForm.skills || ""} onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Certifications</Label><Input value={editForm.certifications || ""} onChange={(e) => setEditForm({ ...editForm, certifications: e.target.value })} /></div>
            <div className="space-y-1"><Label>Date of Birth</Label><Input type="date" value={editForm.dateOfBirth || ""} onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })} /></div>
            <div className="space-y-1"><Label>Tags</Label><Input value={editForm.tags || ""} onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Address</Label><Input value={editForm.address || ""} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Notes</Label><Textarea rows={3} value={editForm.notes || ""} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={editBusy}>{editBusy ? "Saving…" : "Save Changes"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete candidate "${cand.name}"?`}
        description="This will permanently remove the candidate profile, their applications, uploaded documents, offers, and activity history."
        confirmLabel="Delete Candidate"
        destructive
        onConfirm={confirmDelete}
        busy={deleteBusy}
      />

      {/* Transfer to Employee Management Preview Dialog */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Transfer to Employee Management System</DialogTitle>
            <DialogDescription>Preview & verify mapped employee master fields before sending via secure API. Duplicates are blocked automatically.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Object.entries(mapped).map(([k, v]) => (
              <div key={k} className="space-y-1">
                <Label className="text-xs capitalize">{k.replace(/([A-Z])/g, " $1")}</Label>
                <Input className="h-8 text-xs" value={v} onChange={(e) => setMapped((prev) => ({ ...prev, [k]: e.target.value }))} />
              </div>
            ))}
          </div>
          {cand.documents.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <Label className="text-xs font-semibold">Select Joining Documents to Transfer</Label>
              {cand.documents.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-xs">
                  <Checkbox
                    checked={selectedDocs.includes(d.id)}
                    onCheckedChange={(checked) =>
                      setSelectedDocs((prev) => (checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)))
                    }
                  />
                  <span>{d.category}: {d.fileName}</span>
                </label>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="outline" onClick={() => setTransferOpen(false)}>Cancel</Button>
            <Button onClick={executeTransfer} disabled={transferBusy}>
              {transferBusy ? "Transferring…" : "Confirm & Transfer"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Email Dialog */}
      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Email {cand.name}</DialogTitle>
            <DialogDescription>Sent via Gmail OAuth when connected, otherwise saved in communication history.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>To</Label><Input value={cand.email} readOnly /></div>
            <div className="space-y-1"><Label>Subject</Label><Input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} /></div>
            <div className="space-y-1"><Label>Message</Label><Textarea rows={5} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEmailOpen(false)}>Cancel</Button>
              <Button
                onClick={async () => {
                  const res = await apiClient.sendEmail({ candidateId: cand.id, toEmail: cand.email, subject: emailSubject, body: emailBody });
                  toast.success(res.message);
                  setEmailOpen(false);
                  setEmailSubject("");
                  setEmailBody("");
                  load();
                }}
              >
                Send / Log Email
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
