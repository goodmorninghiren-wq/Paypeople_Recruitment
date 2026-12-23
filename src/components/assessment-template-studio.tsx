"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  FileQuestion,
  FileSpreadsheet,
  GripVertical,
  LayoutGrid,
  List,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Job } from "@/lib/client";
import {
  CandidatePreviewDialog,
  CsvImportDialog,
  QUESTION_TYPE_META,
  QuestionBankDialog,
  QuestionEditorDialog,
  safeParseArr,
  type StudioQuestion,
  type StudioSection,
  type StudioTemplate,
} from "@/components/assessment-template-modals";

const STATUS_STYLE: Record<string, string> = {
  Active: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Draft: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Archived: "border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-400",
};

const CA_DEPARTMENTS = [
  "Indirect Tax (GST)",
  "Direct Tax & Litigation",
  "Audit & Assurance",
  "US Tax & Accounting",
  "Accounting & Bookkeeping",
  "Company Law & ROC",
  "Advisory & Valuation",
];

async function sfetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

function exportTemplateCsv(tpl: StudioTemplate) {
  const esc = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    "type,topic,prompt,options,correctAnswers,marks,negativeMarks,explanation",
    ...tpl.questions.map((q) =>
      [
        esc(q.type),
        esc(q.topic),
        esc(q.prompt),
        esc(safeParseArr(q.optionsJson).join("|")),
        esc(safeParseArr(q.correctAnswerJson).join("|")),
        q.marks,
        q.negativeMarks,
        esc(q.explanation || ""),
      ].join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-questions.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast.success("Exported questions CSV");
}

function TemplateTypePills({ questions }: { questions: StudioQuestion[] }) {
  const counts: Record<string, number> = {};
  for (const q of questions) counts[q.type] = (counts[q.type] ?? 0) + 1;
  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(counts).map(([type, count]) => (
        <Badge key={type} variant="outline" className={`px-1.5 py-0 text-[9px] font-medium ${QUESTION_TYPE_META[type]?.color || ""}`}>
          {count} {QUESTION_TYPE_META[type]?.short || type}
        </Badge>
      ))}
      {questions.length === 0 && <span className="text-[10px] text-muted-foreground">No questions yet</span>}
    </div>
  );
}

export function AssessmentTemplateStudio({
  templates,
  jobs,
  onReload,
  onAssignTemplate,
  createOpenExternal,
  onCreateOpenChange,
}: {
  templates: StudioTemplate[];
  jobs: Job[];
  onReload: () => Promise<void>;
  onAssignTemplate: (tpl: StudioTemplate) => void;
  createOpenExternal?: boolean;
  onCreateOpenChange?: (open: boolean) => void;
}) {
  // Library filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Active template open in Studio Builder
  const [activeId, setActiveId] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState("questions");
  const [activeSectionFilter, setActiveSectionFilter] = useState("all");
  const [qSearch, setQSearch] = useState("");
  const [qTypeFilter, setQTypeFilter] = useState("all");
  const [dragQId, setDragQId] = useState<string | null>(null);

  // Create Template dialog
  const [internalCreateOpen, setInternalCreateOpen] = useState(false);
  const createOpen = createOpenExternal ?? internalCreateOpen;
  const setCreateOpen = onCreateOpenChange ?? setInternalCreateOpen;
  const [newForm, setNewForm] = useState({
    name: "",
    description: "",
    jobId: "",
    department: "Indirect Tax (GST)",
    durationMinutes: 45,
    passingMarks: "",
    negativeMarkingEnabled: false,
    negativeMarkValue: 0.25,
    resultVisibility: "after_evaluation",
    defaultSectionTitle: "Section A — Core Assessment",
    instructions: "Read every question carefully. Keep your camera & microphone enabled if requested.",
    status: "Draft",
  });

  // Builder Settings form
  const [settingsForm, setSettingsForm] = useState({
    name: "",
    description: "",
    jobId: "",
    department: "",
    durationMinutes: 45,
    passingMarks: "",
    negativeMarkingEnabled: false,
    negativeMarkValue: 0.25,
    randomiseQuestions: false,
    allowNavigation: true,
    resultVisibility: "after_evaluation",
    showFeedbackAfterSubmit: false,
    status: "Draft",
    instructions: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Section dialog
  const [secDialog, setSecDialog] = useState<{ open: boolean; editing: StudioSection | null }>({ open: false, editing: null });
  const [secTitle, setSecTitle] = useState("");
  const [secDesc, setSecDesc] = useState("");

  // Question / Preview / Bank / CSV / Confirm Delete dialogs
  const [qEditor, setQEditor] = useState<{ open: boolean; editing: StudioQuestion | null }>({ open: false, editing: null });
  const [previewTpl, setPreviewTpl] = useState<StudioTemplate | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: "template" | "question" | "section"; id: string; label: string; assigned?: number } | null>(null);

  const activeTpl = useMemo(() => templates.find((t) => t.id === activeId) || null, [templates, activeId]);

  useEffect(() => {
    if (!activeTpl) return;
    setSettingsForm({
      name: activeTpl.name,
      description: activeTpl.description || "",
      jobId: activeTpl.jobId || "",
      department: activeTpl.department || "",
      durationMinutes: activeTpl.durationMinutes,
      passingMarks: activeTpl.passingMarks !== null && activeTpl.passingMarks !== undefined ? String(activeTpl.passingMarks) : "",
      negativeMarkingEnabled: Boolean(activeTpl.negativeMarkingEnabled),
      negativeMarkValue: activeTpl.negativeMarkValue ?? 0.25,
      randomiseQuestions: Boolean(activeTpl.randomiseQuestions),
      allowNavigation: activeTpl.allowNavigation !== false,
      resultVisibility: activeTpl.resultVisibility || "after_evaluation",
      showFeedbackAfterSubmit: Boolean(activeTpl.showFeedbackAfterSubmit),
      status: activeTpl.status || "Draft",
      instructions: activeTpl.instructions || "",
    });
  }, [activeTpl?.id, activeTpl?.version]);

  const departments = useMemo(
    () => Array.from(new Set(templates.map((t) => t.department).filter(Boolean))).sort(),
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = templates.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (deptFilter !== "all" && t.department !== deptFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.questions.some((qs) => qs.topic.toLowerCase().includes(q))
      );
    });
    if (sortBy === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "questions") return [...list].sort((a, b) => b.questions.length - a.questions.length);
    if (sortBy === "marks") return [...list].sort((a, b) => b.totalMarks - a.totalMarks);
    return list;
  }, [templates, search, statusFilter, deptFilter, sortBy]);

  const jobMap = useMemo(() => new Map(jobs.map((j) => [j.id, j.title])), [jobs]);

  const kpis = useMemo(() => ({
    total: templates.length,
    active: templates.filter((t) => t.status === "Active").length,
    draft: templates.filter((t) => t.status === "Draft").length,
    questions: templates.reduce((acc, t) => acc + t.questions.length, 0),
    assigned: templates.reduce((acc, t) => acc + t._count.assignments, 0),
  }), [templates]);

  async function handleDuplicateTemplate(tpl: StudioTemplate) {
    try {
      const copy = await sfetch<StudioTemplate>("/api/assessments/templates", {
        method: "POST",
        body: JSON.stringify({ action: "duplicate", sourceId: tpl.id }),
      });
      toast.success(`Duplicated as "${copy.name}"`);
      await onReload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to duplicate");
    }
  }

  async function handleSetStatus(tpl: StudioTemplate, status: string) {
    try {
      await sfetch("/api/assessments/templates", {
        method: "PUT",
        body: JSON.stringify({ id: tpl.id, action: "set_status", status }),
      });
      toast.success(`Template marked ${status}`);
      await onReload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === "template") {
        const res = await sfetch<{ archived?: boolean }>(`/api/assessments/templates?id=${deleteTarget.id}`, { method: "DELETE" });
        toast.success(res.archived ? "Template archived (has existing assignments)" : "Template deleted");
        if (activeId === deleteTarget.id) setActiveId(null);
      } else if (deleteTarget.kind === "section") {
        await sfetch(`/api/assessments/templates/questions?kind=section&id=${deleteTarget.id}`, { method: "DELETE" });
        toast.success("Section removed (questions preserved)");
        setActiveSectionFilter("all");
      } else {
        await sfetch(`/api/assessments/templates/questions?id=${deleteTarget.id}`, { method: "DELETE" });
        toast.success("Question deleted");
      }
      setDeleteTarget(null);
      await onReload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function reorderQuestions(orderedIds: string[]) {
    try {
      await sfetch("/api/assessments/templates/questions", {
        method: "PUT",
        body: JSON.stringify({ action: "reorder", orderedIds }),
      });
      await onReload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reorder failed");
    }
  }

  async function moveQuestion(qid: string, dir: -1 | 1) {
    if (!activeTpl) return;
    const ids = activeTpl.questions.map((q) => q.id);
    const i = ids.indexOf(qid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await reorderQuestions(ids);
  }

  async function moveSection(sid: string, dir: -1 | 1) {
    if (!activeTpl) return;
    const ids = activeTpl.sections.map((s) => s.id);
    const i = ids.indexOf(sid);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await sfetch("/api/assessments/templates/questions", {
      method: "PUT",
      body: JSON.stringify({ action: "reorder_sections", orderedIds: ids }),
    });
    await onReload();
  }

  // ===================================================================
  // STUDIO BUILDER VIEW (WHEN A TEMPLATE IS OPEN)
  // ===================================================================
  if (activeTpl) {
    const secMap = new Map(activeTpl.sections.map((s) => [s.id, s.title]));
    const filteredQs = activeTpl.questions.filter((q) => {
      if (activeSectionFilter !== "all" && q.sectionId !== activeSectionFilter) return false;
      if (qTypeFilter !== "all" && q.type !== qTypeFilter) return false;
      if (!qSearch.trim()) return true;
      const needle = qSearch.toLowerCase();
      return q.prompt.toLowerCase().includes(needle) || q.topic.toLowerCase().includes(needle);
    });

    const passPct =
      activeTpl.passingMarks !== null && activeTpl.totalMarks > 0
        ? Math.round((activeTpl.passingMarks / activeTpl.totalMarks) * 100)
        : null;

    // Coverage analytics
    const byType = Object.entries(QUESTION_TYPE_META).map(([key, meta]) => {
      const qs = activeTpl.questions.filter((q) => q.type === key);
      return { key, label: meta.label, count: qs.length, marks: qs.reduce((s, x) => s + x.marks, 0) };
    });
    const bySection = activeTpl.sections.map((s) => {
      const qs = activeTpl.questions.filter((q) => q.sectionId === s.id);
      return { id: s.id, title: s.title, count: qs.length, marks: qs.reduce((acc, x) => acc + x.marks, 0) };
    });
    const topicAgg = new Map<string, { count: number; marks: number }>();
    for (const q of activeTpl.questions) {
      const prev = topicAgg.get(q.topic || "General") ?? { count: 0, marks: 0 };
      topicAgg.set(q.topic || "General", { count: prev.count + 1, marks: prev.marks + q.marks });
    }
    const byTopic = [...topicAgg.entries()].sort((a, b) => b[1].marks - a[1].marks);

    const invalidObjCount = activeTpl.questions.filter((q) => {
      if (q.type === "descriptive") return false;
      return safeParseArr(q.optionsJson).length < 2 || safeParseArr(q.correctAnswerJson).length === 0;
    }).length;

    const readiness = [
      { ok: activeTpl.questions.length > 0, label: "Has at least 1 question" },
      { ok: invalidObjCount === 0, label: "All MCQ/Dropdown questions have ≥2 options & correct answer key" },
      { ok: activeTpl.passingMarks === null || activeTpl.passingMarks <= activeTpl.totalMarks, label: "Passing marks do not exceed total marks" },
      { ok: Boolean(activeTpl.instructions?.trim()), label: "Candidate instructions configured" },
      { ok: activeTpl.status === "Active", label: "Template status is Active (ready to assign)" },
    ];

    return (
      <div className="space-y-4">
        {/* STICKY STUDIO HEADER */}
        <Card className="border-primary/20">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setActiveId(null)}>
                    <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Templates
                  </Button>
                  <span className="text-muted-foreground">/</span>
                  <h2 className="text-lg font-bold tracking-tight">{activeTpl.name}</h2>
                  <Badge variant="outline" className="font-mono text-[10px]">v{activeTpl.version}</Badge>
                </div>
                <p className="pl-1 text-xs text-muted-foreground">
                  {activeTpl.department || "General"}
                  {activeTpl.jobId && jobMap.get(activeTpl.jobId) ? ` · Linked Job: ${jobMap.get(activeTpl.jobId)}` : ""}
                  {activeTpl.description ? ` · ${activeTpl.description}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Select value={activeTpl.status} onValueChange={(v) => handleSetStatus(activeTpl, v)}>
                  <SelectTrigger className={`h-8 w-28 text-xs font-medium ${STATUS_STYLE[activeTpl.status] || ""}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Draft">Draft</SelectItem>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setPreviewTpl(activeTpl)}>
                  <Eye className="mr-1 h-3.5 w-3.5" /> Preview
                </Button>
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => handleDuplicateTemplate(activeTpl)}>
                  <Copy className="mr-1 h-3.5 w-3.5" /> Duplicate
                </Button>
                <Button size="sm" className="h-8 text-xs" onClick={() => onAssignTemplate(activeTpl)}>
                  <Video className="mr-1 h-3.5 w-3.5" /> Assign
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t pt-2.5 text-[11px]">
              <Badge variant="secondary">{activeTpl.sections.length} Sections</Badge>
              <Badge variant="secondary">{activeTpl.questions.length} Questions</Badge>
              <Badge variant="secondary">{activeTpl.totalMarks} Total Marks</Badge>
              <Badge variant="secondary">
                Passing: {activeTpl.passingMarks !== null ? `${activeTpl.passingMarks} (${passPct ?? 0}%)` : "50% default"}
              </Badge>
              <Badge variant="secondary">{activeTpl.durationMinutes} min</Badge>
              <Badge variant="secondary">{activeTpl._count.assignments} Assigned</Badge>
              {activeTpl.negativeMarkingEnabled && (
                <Badge variant="outline" className="border-amber-500/40 text-amber-700">Neg: -{activeTpl.negativeMarkValue ?? 0.25}</Badge>
              )}
              {activeTpl.randomiseQuestions && <Badge variant="outline">Shuffled</Badge>}
            </div>
          </CardContent>
        </Card>

        {/* BUILDER TABS */}
        <Tabs value={studioTab} onValueChange={setStudioTab}>
          <TabsList>
            <TabsTrigger value="questions"><FileQuestion className="mr-1.5 h-3.5 w-3.5" /> Sections &amp; Questions ({activeTpl.questions.length})</TabsTrigger>
            <TabsTrigger value="settings"><Settings2 className="mr-1.5 h-3.5 w-3.5" /> Template Settings</TabsTrigger>
            <TabsTrigger value="coverage"><BarChart3 className="mr-1.5 h-3.5 w-3.5" /> Coverage &amp; Readiness</TabsTrigger>
          </TabsList>

          {/* ---------- TAB 1: SECTIONS & QUESTIONS ---------- */}
          <TabsContent value="questions" className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-4">
              {/* LEFT: SECTION MANAGER */}
              <Card className="h-fit lg:col-span-1">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sections</CardTitle>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => {
                        setSecTitle("");
                        setSecDesc("");
                        setSecDialog({ open: true, editing: null });
                      }}
                    >
                      <Plus className="mr-0.5 h-3 w-3" /> Add
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1 p-2 pt-0 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveSectionFilter("all")}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors ${
                      activeSectionFilter === "all" ? "bg-primary text-primary-foreground font-medium" : "hover:bg-muted"
                    }`}
                  >
                    <span>All Sections</span>
                    <span className="text-[10px] opacity-80">{activeTpl.questions.length} Qs</span>
                  </button>
                  {activeTpl.sections.map((sec, sIdx) => {
                    const sQs = activeTpl.questions.filter((q) => q.sectionId === sec.id);
                    const sMarks = sQs.reduce((a, b) => a + b.marks, 0);
                    return (
                      <div
                        key={sec.id}
                        className={`group rounded-md border p-2 transition-colors ${
                          activeSectionFilter === sec.id ? "border-primary bg-primary/5" : "border-transparent hover:bg-muted/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSectionFilter(sec.id)}
                          className="w-full text-left"
                        >
                          <p className="truncate font-medium">{sec.title}</p>
                          <p className="text-[10px] text-muted-foreground">{sQs.length} Qs · {sMarks} marks</p>
                        </button>
                        <div className="mt-1 flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                          <Button size="sm" variant="ghost" className="h-5 w-5 p-0" disabled={sIdx === 0} onClick={() => moveSection(sec.id, -1)}>
                            <ArrowUp className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-5 w-5 p-0" disabled={sIdx === activeTpl.sections.length - 1} onClick={() => moveSection(sec.id, 1)}>
                            <ArrowDown className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-5 w-5 p-0"
                            onClick={() => {
                              setSecTitle(sec.title);
                              setSecDesc(sec.description || "");
                              setSecDialog({ open: true, editing: sec });
                            }}
                          >
                            <Edit3 className="h-3 w-3" />
                          </Button>
                          {activeTpl.sections.length > 1 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-5 w-5 p-0 text-destructive"
                              onClick={() => setDeleteTarget({ kind: "section", id: sec.id, label: sec.title })}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {/* RIGHT: QUESTION LIST & TOOLBAR */}
              <div className="space-y-3 lg:col-span-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-56">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        className="h-8 pl-8 text-xs"
                        placeholder="Search prompt or topic…"
                        value={qSearch}
                        onChange={(e) => setQSearch(e.target.value)}
                      />
                    </div>
                    <Select value={qTypeFilter} onValueChange={setQTypeFilter}>
                      <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Types</SelectItem>
                        {Object.entries(QUESTION_TYPE_META).map(([k, m]) => <SelectItem key={k} value={k}>{m.short}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" className="h-8 text-[11px]" onClick={() => setBankOpen(true)}>
                      <Database className="mr-1 h-3.5 w-3.5" /> Question Bank
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-[11px]" onClick={() => setCsvOpen(true)}>
                      <FileSpreadsheet className="mr-1 h-3.5 w-3.5" /> Import CSV
                    </Button>
                    {activeTpl.questions.length > 0 && (
                      <Button size="sm" variant="outline" className="h-8 text-[11px]" onClick={() => exportTemplateCsv(activeTpl)}>
                        <Download className="mr-1 h-3.5 w-3.5" /> Export
                      </Button>
                    )}
                    <Button size="sm" className="h-8 text-[11px]" onClick={() => setQEditor({ open: true, editing: null })}>
                      <Plus className="mr-1 h-3.5 w-3.5" /> Add Question
                    </Button>
                  </div>
                </div>

                {filteredQs.length === 0 ? (
                  <Card>
                    <CardContent className="space-y-2 p-10 text-center text-xs text-muted-foreground">
                      <FileQuestion className="mx-auto h-8 w-8 opacity-40" />
                      <p>No questions match this view yet.</p>
                      <div className="flex justify-center gap-2 pt-1">
                        <Button size="sm" onClick={() => setQEditor({ open: true, editing: null })}>
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add First Question
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setCsvOpen(true)}>
                          <FileSpreadsheet className="mr-1 h-3.5 w-3.5" /> Bulk Import CSV
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-2.5">
                    {filteredQs.map((q) => {
                      const globalIdx = activeTpl.questions.findIndex((x) => x.id === q.id);
                      const options = safeParseArr(q.optionsJson);
                      const correct = safeParseArr(q.correctAnswerJson);
                      const meta = QUESTION_TYPE_META[q.type];
                      const missingKey = q.type !== "descriptive" && (options.length < 2 || correct.length === 0);

                      return (
                        <Card
                          key={q.id}
                          draggable={activeSectionFilter === "all" && !qSearch && qTypeFilter === "all"}
                          onDragStart={() => setDragQId(q.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (!dragQId || dragQId === q.id) return;
                            const ids = activeTpl.questions.map((x) => x.id);
                            const from = ids.indexOf(dragQId);
                            const to = ids.indexOf(q.id);
                            if (from < 0 || to < 0) return;
                            const [moved] = ids.splice(from, 1);
                            ids.splice(to, 0, moved);
                            setDragQId(null);
                            reorderQuestions(ids);
                          }}
                          className={`transition-colors ${dragQId === q.id ? "border-primary opacity-60" : ""} ${missingKey ? "border-red-400/60" : ""}`}
                        >
                          <CardContent className="p-3.5 text-xs space-y-2.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-start gap-2">
                                <GripVertical className="mt-0.5 h-4 w-4 shrink-0 cursor-grab text-muted-foreground/60" />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-bold text-primary">Q{globalIdx + 1}</span>
                                    <Badge variant="outline" className={`text-[9px] ${meta?.color || ""}`}>{meta?.short || q.type}</Badge>
                                    <Badge variant="secondary" className="text-[9px]">{q.topic}</Badge>
                                    {q.sectionId && secMap.get(q.sectionId) && (
                                      <span className="text-[10px] text-muted-foreground">{secMap.get(q.sectionId)}</span>
                                    )}
                                    <Badge variant="outline" className="text-[9px] font-semibold">+{q.marks}m</Badge>
                                    {q.negativeMarks > 0 && (
                                      <Badge variant="outline" className="border-amber-500/40 text-[9px] text-amber-700">-{q.negativeMarks}m</Badge>
                                    )}
                                    {q.partialMarking && (
                                      <Badge variant="outline" className="text-[9px]">Partial</Badge>
                                    )}
                                    {missingKey && (
                                      <Badge variant="destructive" className="text-[9px]">Missing Answer Key</Badge>
                                    )}
                                  </div>
                                  <p className="text-[13px] font-medium leading-snug">{q.prompt}</p>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Move Up" disabled={globalIdx === 0} onClick={() => moveQuestion(q.id, -1)}>
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Move Down" disabled={globalIdx === activeTpl.questions.length - 1} onClick={() => moveQuestion(q.id, 1)}>
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Edit Question" onClick={() => setQEditor({ open: true, editing: q })}>
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0"
                                  title="Duplicate Question"
                                  onClick={async () => {
                                    await sfetch("/api/assessments/templates/questions", {
                                      method: "POST",
                                      body: JSON.stringify({ action: "duplicate", templateId: activeTpl.id, questionId: q.id }),
                                    });
                                    toast.success("Question duplicated");
                                    await onReload();
                                  }}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 text-destructive"
                                  title="Delete Question"
                                  onClick={() => setDeleteTarget({ kind: "question", id: q.id, label: `Q${globalIdx + 1}: ${q.prompt.slice(0, 60)}` })}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>

                            {q.type !== "descriptive" ? (
                              <div className="grid gap-1.5 pl-6 sm:grid-cols-2">
                                {options.map((opt, i) => {
                                  const isRight = correct.includes(opt);
                                  return (
                                    <div
                                      key={i}
                                      className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] ${
                                        isRight
                                          ? "border-emerald-500/50 bg-emerald-500/10 font-medium text-emerald-800 dark:text-emerald-300"
                                          : "bg-muted/20 text-muted-foreground"
                                      }`}
                                    >
                                      {isRight ? <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" /> : <span className="w-3 text-center font-mono text-[10px]">{String.fromCharCode(65 + i)}</span>}
                                      <span className="truncate">{opt}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="pl-6 text-[11px] text-muted-foreground">
                                Manual descriptive answer · Max {q.maxWords ?? 500} words · {q.maxChars ?? 5000} chars
                                {q.minChars ? ` (min ${q.minChars} chars)` : ""}
                              </p>
                            )}

                            {q.explanation && (
                              <p className="pl-6 text-[11px] italic text-muted-foreground">
                                Note: {q.explanation}
                              </p>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ---------- TAB 2: TEMPLATE SETTINGS ---------- */}
          <TabsContent value="settings">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Template Configuration</CardTitle>
                <CardDescription className="text-xs">Saving settings increments the template version (`v{activeTpl.version}` → `v{activeTpl.version + 1}`). Existing completed attempts retain their immutable snapshot.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 text-xs sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1">
                  <Label>Template Name *</Label>
                  <Input value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <Label>Description</Label>
                  <Textarea rows={2} value={settingsForm.description} onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })} placeholder="Internal description of what this assessment evaluates…" />
                </div>
                <div className="space-y-1">
                  <Label>Department / Practice Area</Label>
                  <Input list="ca-depts" value={settingsForm.department} onChange={(e) => setSettingsForm({ ...settingsForm, department: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Linked Job Position (optional)</Label>
                  <Select value={settingsForm.jobId || "none"} onValueChange={(v) => setSettingsForm({ ...settingsForm, jobId: v === "none" ? "" : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No specific job</SelectItem>
                      {jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Default Duration (minutes)</Label>
                  <Input type="number" min={5} value={settingsForm.durationMinutes} onChange={(e) => setSettingsForm({ ...settingsForm, durationMinutes: Number(e.target.value) })} />
                </div>
                <div className="space-y-1">
                  <Label>
                    Passing Marks (of {activeTpl.totalMarks})
                    {settingsForm.passingMarks !== "" && activeTpl.totalMarks > 0 && (
                      <span className="ml-1.5 text-[10px] text-primary">
                        ({Math.round((Number(settingsForm.passingMarks) / activeTpl.totalMarks) * 100)}%)
                      </span>
                    )}
                  </Label>
                  <Input type="number" min={0} step={0.5} value={settingsForm.passingMarks} onChange={(e) => setSettingsForm({ ...settingsForm, passingMarks: e.target.value })} placeholder="Leave blank for 50% default" />
                </div>
                <div className="space-y-1">
                  <Label>Result Visibility to Candidate</Label>
                  <Select value={settingsForm.resultVisibility} onValueChange={(v) => setSettingsForm({ ...settingsForm, resultVisibility: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="after_evaluation">Show After Manual Evaluation</SelectItem>
                      <SelectItem value="immediate_marks">Show Marks Immediately</SelectItem>
                      <SelectItem value="percentage_only">Show Percentage Only</SelectItem>
                      <SelectItem value="confirmation_only">Submission Confirmation Only</SelectItem>
                      <SelectItem value="hidden">Hide Results from Candidate</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Template Status</Label>
                  <Select value={settingsForm.status} onValueChange={(v) => setSettingsForm({ ...settingsForm, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Draft">Draft</SelectItem>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-2 grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-2">
                    <span>Enable Negative Marking by default</span>
                    <Switch checked={settingsForm.negativeMarkingEnabled} onCheckedChange={(v) => setSettingsForm({ ...settingsForm, negativeMarkingEnabled: v })} />
                  </label>
                  <div className="flex items-center gap-2">
                    <Label className="shrink-0">Default Penalty:</Label>
                    <Input
                      type="number"
                      min={0}
                      step={0.25}
                      disabled={!settingsForm.negativeMarkingEnabled}
                      className="h-8 w-24 text-xs"
                      value={settingsForm.negativeMarkValue}
                      onChange={(e) => setSettingsForm({ ...settingsForm, negativeMarkValue: Number(e.target.value) })}
                    />
                  </div>
                  <label className="flex items-center justify-between gap-2">
                    <span>Randomise question order per candidate</span>
                    <Switch checked={settingsForm.randomiseQuestions} onCheckedChange={(v) => setSettingsForm({ ...settingsForm, randomiseQuestions: v })} />
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span>Allow free navigation between questions</span>
                    <Switch checked={settingsForm.allowNavigation} onCheckedChange={(v) => setSettingsForm({ ...settingsForm, allowNavigation: v })} />
                  </label>
                  <label className="flex items-center justify-between gap-2 sm:col-span-2">
                    <span>Reveal answer keys &amp; explanations after submission</span>
                    <Switch checked={settingsForm.showFeedbackAfterSubmit} onCheckedChange={(v) => setSettingsForm({ ...settingsForm, showFeedbackAfterSubmit: v })} />
                  </label>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <Label>Candidate Instructions</Label>
                  <Textarea rows={3} value={settingsForm.instructions} onChange={(e) => setSettingsForm({ ...settingsForm, instructions: e.target.value })} />
                </div>

                <div className="sm:col-span-2 flex justify-between pt-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteTarget({ kind: "template", id: activeTpl.id, label: activeTpl.name, assigned: activeTpl._count.assignments })}
                  >
                    {activeTpl._count.assignments > 0 ? <><Archive className="mr-1.5 h-3.5 w-3.5" /> Archive Template</> : <><Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete Template</>}
                  </Button>
                  <Button
                    disabled={savingSettings || !settingsForm.name.trim()}
                    onClick={async () => {
                      setSavingSettings(true);
                      try {
                        await sfetch("/api/assessments/templates", {
                          method: "PUT",
                          body: JSON.stringify({ id: activeTpl.id, ...settingsForm }),
                        });
                        toast.success("Template settings saved");
                        await onReload();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Save failed");
                      } finally {
                        setSavingSettings(false);
                      }
                    }}
                  >
                    {savingSettings ? "Saving…" : "Save Settings"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------- TAB 3: COVERAGE & READINESS ---------- */}
          <TabsContent value="coverage" className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Readiness Checklist</CardTitle>
                <CardDescription className="text-xs">Ensure this template is complete before assigning to candidates.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {readiness.map((item) => (
                  <div key={item.label} className="flex items-center gap-2 rounded-md border p-2.5">
                    {item.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                    )}
                    <span className={item.ok ? "" : "text-muted-foreground"}>{item.label}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Marks Distribution by Question Type</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {byType.map((t) => {
                  const pct = activeTpl.totalMarks > 0 ? Math.round((t.marks / activeTpl.totalMarks) * 100) : 0;
                  return (
                    <div key={t.key} className="space-y-1">
                      <div className="flex justify-between">
                        <span>{t.label}</span>
                        <span className="font-medium tabular-nums">{t.count} Qs · {t.marks}m ({pct}%)</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Section Weightage</CardTitle></CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {bySection.map((s) => {
                  const pct = activeTpl.totalMarks > 0 ? Math.round((s.marks / activeTpl.totalMarks) * 100) : 0;
                  return (
                    <div key={s.id} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="truncate font-medium">{s.title}</span>
                        <span className="tabular-nums text-muted-foreground">{s.count} Qs · {s.marks}m ({pct}%)</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-cyan-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Topic / Skill Coverage</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {byTopic.length === 0 ? (
                  <p className="text-muted-foreground">Add questions to inspect topic distribution.</p>
                ) : (
                  byTopic.map(([topic, stat]) => {
                    const pct = activeTpl.totalMarks > 0 ? Math.round((stat.marks / activeTpl.totalMarks) * 100) : 0;
                    return (
                      <div key={topic} className="flex items-center justify-between rounded border px-2.5 py-1.5">
                        <span className="font-medium">{topic}</span>
                        <span className="tabular-nums text-muted-foreground">{stat.count} Qs · {stat.marks}m ({pct}%)</span>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* SECTION DIALOG */}
        <Dialog open={secDialog.open} onOpenChange={(o) => setSecDialog((p) => ({ ...p, open: o }))}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>{secDialog.editing ? "Edit Section" : "Add Section"}</DialogTitle></DialogHeader>
            <div className="space-y-3 text-xs">
              <div className="space-y-1"><Label>Section Title *</Label><Input value={secTitle} onChange={(e) => setSecTitle(e.target.value)} placeholder="e.g. Section B — Practical GST Case Study" /></div>
              <div className="space-y-1"><Label>Description (optional)</Label><Textarea rows={2} value={secDesc} onChange={(e) => setSecDesc(e.target.value)} /></div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSecDialog({ open: false, editing: null })}>Cancel</Button>
                <Button
                  disabled={!secTitle.trim()}
                  onClick={async () => {
                    await sfetch("/api/assessments/templates/questions", {
                      method: secDialog.editing ? "PUT" : "POST",
                      body: JSON.stringify(
                        secDialog.editing
                          ? { kind: "section", id: secDialog.editing.id, title: secTitle, description: secDesc }
                          : { kind: "section", templateId: activeTpl.id, title: secTitle, description: secDesc }
                      ),
                    });
                    toast.success(secDialog.editing ? "Section updated" : "Section added");
                    setSecDialog({ open: false, editing: null });
                    await onReload();
                  }}
                >
                  Save Section
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* SHARED MODALS */}
        <QuestionEditorDialog
          open={qEditor.open}
          onOpenChange={(o) => setQEditor((p) => ({ ...p, open: o }))}
          template={activeTpl}
          editing={qEditor.editing}
          defaultSectionId={activeSectionFilter !== "all" ? activeSectionFilter : activeTpl.sections[0]?.id || ""}
          onSaved={onReload}
        />
        <CandidatePreviewDialog open={Boolean(previewTpl)} onOpenChange={(o) => !o && setPreviewTpl(null)} template={previewTpl} />
        <QuestionBankDialog open={bankOpen} onOpenChange={setBankOpen} template={activeTpl} onImported={onReload} />
        <CsvImportDialog open={csvOpen} onOpenChange={setCsvOpen} template={activeTpl} onImported={onReload} />
        <DeleteConfirmDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={confirmDelete} />
        <datalist id="ca-depts">{CA_DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
      </div>
    );
  }

  // ===================================================================
  // TEMPLATES LIBRARY VIEW
  // ===================================================================
  return (
    <div className="space-y-4">
      {/* KPI STRIP */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Total Templates", kpis.total],
          ["Active", kpis.active],
          ["Drafts", kpis.draft],
          ["Question Bank", kpis.questions],
          ["Total Assigned", kpis.assigned],
        ].map(([label, val]) => (
          <Card key={String(label)}>
            <CardContent className="p-3">
              <p className="text-[11px] text-muted-foreground">{label}</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* FILTER & ACTION TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input className="h-8 pl-8 text-xs" placeholder="Search template, dept, topic…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="Draft">Draft</SelectItem>
              <SelectItem value="Archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          <Select value={deptFilter} onValueChange={setDeptFilter}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {departments.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="name">Name (A–Z)</SelectItem>
              <SelectItem value="questions">Most Questions</SelectItem>
              <SelectItem value="marks">Highest Marks</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border p-0.5">
            <Button size="sm" variant={viewMode === "grid" ? "secondary" : "ghost"} className="h-7 w-7 p-0" onClick={() => setViewMode("grid")}><LayoutGrid className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant={viewMode === "table" ? "secondary" : "ghost"} className="h-7 w-7 p-0" onClick={() => setViewMode("table")}><List className="h-3.5 w-3.5" /></Button>
          </div>
          <Button size="sm" className="h-8 text-xs" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> New Template
          </Button>
        </div>
      </div>

      {/* GRID / TABLE LIST */}
      {filteredTemplates.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 p-10 text-center text-xs text-muted-foreground">
            <FileQuestion className="mx-auto h-8 w-8 opacity-40" />
            <p>No assessment templates match your filter.</p>
            <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="mr-1 h-3.5 w-3.5" /> Create Template</Button>
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates.map((t) => {
            const passPct = t.passingMarks !== null && t.totalMarks > 0 ? Math.round((t.passingMarks / t.totalMarks) * 100) : null;
            return (
              <Card key={t.id} className="flex flex-col justify-between transition-colors hover:border-primary/40">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-sm">{t.name}</CardTitle>
                      <CardDescription className="truncate text-xs">
                        {t.department || "General"} · v{t.version}
                        {t.jobId && jobMap.get(t.jobId) ? ` · ${jobMap.get(t.jobId)}` : ""}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className={`shrink-0 text-[10px] ${STATUS_STYLE[t.status] || ""}`}>{t.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {t.description && <p className="line-clamp-2 text-[11px] text-muted-foreground">{t.description}</p>}
                  <TemplateTypePills questions={t.questions} />
                  <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                    <span>{t.sections.length} sec</span>
                    <span>{t.totalMarks} marks</span>
                    <span>{passPct !== null ? `Pass ${passPct}%` : "Pass 50%"}</span>
                    <span>{t.durationMinutes} min</span>
                    <span>{t._count.assignments} assigned</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t pt-2.5">
                    <div className="flex gap-1">
                      <Button size="sm" className="h-7 text-[11px]" onClick={() => { setActiveId(t.id); setStudioTab("questions"); }}>
                        <Edit3 className="mr-1 h-3 w-3" /> Open Builder
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => onAssignTemplate(t)}>Assign</Button>
                    </div>
                    <div className="flex gap-0.5">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Preview" onClick={() => setPreviewTpl(t)}><Eye className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Duplicate" onClick={() => handleDuplicateTemplate(t)}><Copy className="h-3.5 w-3.5" /></Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-destructive"
                        title={t._count.assignments > 0 ? "Archive" : "Delete"}
                        onClick={() => setDeleteTarget({ kind: "template", id: t.id, label: t.name, assigned: t._count.assignments })}
                      >
                        {t._count.assignments > 0 ? <Archive className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-xs">
              <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">Template</th>
                  <th className="px-3 py-2.5">Department / Role</th>
                  <th className="px-3 py-2.5">Questions</th>
                  <th className="px-3 py-2.5">Marks / Duration</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredTemplates.map((t) => (
                  <tr key={t.id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => { setActiveId(t.id); setStudioTab("questions"); }} className="font-semibold hover:text-primary text-left">
                        {t.name}
                      </button>
                      <p className="text-[10px] text-muted-foreground">v{t.version} · {t.sections.length} section(s) · {t._count.assignments} assigned</p>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{t.department || "General"}</td>
                    <td className="px-3 py-2.5"><TemplateTypePills questions={t.questions} /></td>
                    <td className="px-3 py-2.5 tabular-nums">{t.totalMarks}m · {t.durationMinutes} min</td>
                    <td className="px-3 py-2.5"><Badge variant="outline" className={`text-[10px] ${STATUS_STYLE[t.status] || ""}`}>{t.status}</Badge></td>
                    <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="secondary" className="h-6 text-[10px]" onClick={() => { setActiveId(t.id); setStudioTab("questions"); }}>Builder</Button>
                      <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => setPreviewTpl(t)}>Preview</Button>
                      <Button size="sm" variant="ghost" className="h-6 px-1.5" onClick={() => handleDuplicateTemplate(t)}><Copy className="h-3 w-3" /></Button>
                      <Button size="sm" variant="ghost" className="h-6 px-1.5 text-destructive" onClick={() => setDeleteTarget({ kind: "template", id: t.id, label: t.name, assigned: t._count.assignments })}><Trash2 className="h-3 w-3" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* CREATE TEMPLATE DIALOG */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Assessment Template</DialogTitle>
            <DialogDescription>Configure basics now, then add sections &amp; questions inside the full Builder Studio.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1"><Label>Template Name *</Label><Input placeholder="e.g. Article Assistant – Direct Tax & TDS" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} /></div>
            <div className="sm:col-span-2 space-y-1"><Label>Description</Label><Input placeholder="Short overview of skills evaluated…" value={newForm.description} onChange={(e) => setNewForm({ ...newForm, description: e.target.value })} /></div>
            <div className="space-y-1"><Label>Department</Label><Input list="ca-depts-new" value={newForm.department} onChange={(e) => setNewForm({ ...newForm, department: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Linked Job Position (optional)</Label>
              <Select value={newForm.jobId || "none"} onValueChange={(v) => setNewForm({ ...newForm, jobId: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific job</SelectItem>
                  {jobs.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Duration (min)</Label><Input type="number" min={5} value={newForm.durationMinutes} onChange={(e) => setNewForm({ ...newForm, durationMinutes: Number(e.target.value) })} /></div>
            <div className="space-y-1"><Label>Passing Marks (optional)</Label><Input type="number" min={0} step={0.5} value={newForm.passingMarks} onChange={(e) => setNewForm({ ...newForm, passingMarks: e.target.value })} /></div>
            <div className="space-y-1">
              <Label>Result Visibility</Label>
              <Select value={newForm.resultVisibility} onValueChange={(v) => setNewForm({ ...newForm, resultVisibility: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="after_evaluation">After Manual Evaluation</SelectItem>
                  <SelectItem value="immediate_marks">Show Marks Immediately</SelectItem>
                  <SelectItem value="percentage_only">Percentage Only</SelectItem>
                  <SelectItem value="confirmation_only">Confirmation Only</SelectItem>
                  <SelectItem value="hidden">Hide from Candidate</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Initial Status</Label>
              <Select value={newForm.status} onValueChange={(v) => setNewForm({ ...newForm, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Draft">Draft</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 space-y-1"><Label>First Section Name</Label><Input value={newForm.defaultSectionTitle} onChange={(e) => setNewForm({ ...newForm, defaultSectionTitle: e.target.value })} /></div>
            <label className="flex items-center gap-2 sm:col-span-2">
              <Switch checked={newForm.negativeMarkingEnabled} onCheckedChange={(v) => setNewForm({ ...newForm, negativeMarkingEnabled: v })} />
              <span>Enable negative marking by default (-{newForm.negativeMarkValue})</span>
            </label>
            <div className="sm:col-span-2 space-y-1"><Label>Candidate Instructions</Label><Textarea rows={2} value={newForm.instructions} onChange={(e) => setNewForm({ ...newForm, instructions: e.target.value })} /></div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button
                disabled={!newForm.name.trim()}
                onClick={async () => {
                  try {
                    const created = await sfetch<StudioTemplate>("/api/assessments/templates", {
                      method: "POST",
                      body: JSON.stringify(newForm),
                    });
                    toast.success("Template created — opening Builder!");
                    setCreateOpen(false);
                    setNewForm({ ...newForm, name: "", description: "", jobId: "", passingMarks: "" });
                    await onReload();
                    setActiveId(created.id);
                    setStudioTab("questions");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to create template");
                  }
                }}
              >
                Create &amp; Open Builder
              </Button>
            </div>
          </div>
          <datalist id="ca-depts-new">{CA_DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
        </DialogContent>
      </Dialog>

      <CandidatePreviewDialog open={Boolean(previewTpl)} onOpenChange={(o) => !o && setPreviewTpl(null)} template={previewTpl} />
      <DeleteConfirmDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={confirmDelete} />
    </div>
  );
}

function DeleteConfirmDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: { kind: "template" | "question" | "section"; id: string; label: string; assigned?: number } | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!target) return null;
  const isArchive = target.kind === "template" && Boolean(target.assigned && target.assigned > 0);
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isArchive ? "Archive Template?" : `Delete ${target.kind === "template" ? "Template" : target.kind === "section" ? "Section" : "Question"}?`}
          </DialogTitle>
          <DialogDescription>
            {isArchive
              ? `"${target.label}" has ${target.assigned} existing assignment(s), so it will be archived safely instead of permanently deleted.`
              : target.kind === "section"
                ? `Remove section "${target.label}"? Its questions will be safely moved to the first remaining section.`
                : `Are you sure you want to permanently remove "${target.label}"?`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={onConfirm}>{isArchive ? "Archive" : "Delete"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
