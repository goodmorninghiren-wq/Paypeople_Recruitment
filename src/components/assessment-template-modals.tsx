"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export type StudioSection = {
  id: string;
  title: string;
  description?: string;
  order: number;
};

export type StudioQuestion = {
  id: string;
  sectionId: string | null;
  type: string;
  prompt: string;
  topic: string;
  optionsJson: string;
  correctAnswerJson: string;
  explanation: string;
  marks: number;
  negativeMarks: number;
  partialMarking: boolean;
  minChars?: number;
  maxChars?: number;
  maxWords?: number;
  order: number;
};

export type StudioTemplate = {
  id: string;
  name: string;
  description: string;
  jobId?: string | null;
  department: string;
  instructions?: string;
  durationMinutes: number;
  totalMarks: number;
  passingMarks: number | null;
  randomiseQuestions?: boolean;
  allowNavigation?: boolean;
  negativeMarkingEnabled?: boolean;
  negativeMarkValue?: number;
  resultVisibility: string;
  showFeedbackAfterSubmit?: boolean;
  status: string;
  version: number;
  sections: StudioSection[];
  questions: StudioQuestion[];
  _count: { assignments: number };
};

export const QUESTION_TYPE_META: Record<string, { label: string; short: string; color: string }> = {
  mcq_single: { label: "MCQ (Single Correct)", short: "MCQ", color: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  mcq_multi: { label: "MCQ (Multiple Correct)", short: "Multi", color: "border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300" },
  dropdown: { label: "Dropdown Select", short: "DD", color: "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300" },
  descriptive: { label: "Descriptive (Manual)", short: "Desc", color: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" },
};

const CA_TOPICS = ["GST", "Direct Tax", "Ind AS", "CARO 2020", "Statutory Audit", "TDS", "Tally Prime", "Income Tax", "Form 3CD", "Accounting", "Company Law", "Excel"];

export function safeParseArr(raw: string): string[] {
  try {
    const p = JSON.parse(raw || "[]");
    return Array.isArray(p) ? p.map(String) : [];
  } catch {
    return [];
  }
}

async function qfetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

// =====================================================================
// 1. QUESTION EDITOR DIALOG (CREATE & EDIT)
// =====================================================================
export function QuestionEditorDialog({
  open,
  onOpenChange,
  template,
  editing,
  defaultSectionId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  template: StudioTemplate;
  editing: StudioQuestion | null;
  defaultSectionId: string;
  onSaved: () => void;
}) {
  const [sectionId, setSectionId] = useState("");
  const [type, setType] = useState("mcq_single");
  const [topic, setTopic] = useState("GST");
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correct, setCorrect] = useState<string[]>([]);
  const [marks, setMarks] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0);
  const [partialMarking, setPartialMarking] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [minChars, setMinChars] = useState(0);
  const [maxChars, setMaxChars] = useState(5000);
  const [maxWords, setMaxWords] = useState(500);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      const opts = safeParseArr(editing.optionsJson);
      setSectionId(editing.sectionId || template.sections[0]?.id || "");
      setType(editing.type);
      setTopic(editing.topic || "General");
      setPrompt(editing.prompt);
      setOptions(opts.length >= 2 ? opts : ["", "", "", ""]);
      setCorrect(safeParseArr(editing.correctAnswerJson));
      setMarks(editing.marks);
      setNegativeMarks(editing.negativeMarks);
      setPartialMarking(Boolean(editing.partialMarking));
      setExplanation(editing.explanation || "");
      setMinChars(editing.minChars ?? 0);
      setMaxChars(editing.maxChars ?? 5000);
      setMaxWords(editing.maxWords ?? 500);
    } else {
      setSectionId(defaultSectionId || template.sections[0]?.id || "");
      setType("mcq_single");
      setTopic("GST");
      setPrompt("");
      setOptions(["", "", "", ""]);
      setCorrect([]);
      setMarks(2);
      setNegativeMarks(template.negativeMarkingEnabled ? (template.negativeMarkValue ?? 0.25) : 0);
      setPartialMarking(false);
      setExplanation("");
      setMinChars(0);
      setMaxChars(5000);
      setMaxWords(500);
    }
  }, [open, editing, defaultSectionId, template]);

  const isObjective = type !== "descriptive";
  const filledOptions = options.map((o) => o.trim()).filter(Boolean);

  function updateOption(idx: number, val: string) {
    const oldVal = options[idx]?.trim();
    const next = [...options];
    next[idx] = val;
    setOptions(next);
    if (oldVal && correct.includes(oldVal)) {
      setCorrect((prev) => prev.map((c) => (c === oldVal ? val.trim() : c)).filter(Boolean));
    }
  }

  function removeOption(idx: number) {
    const removed = options[idx]?.trim();
    setOptions((prev) => prev.filter((_, i) => i !== idx));
    if (removed) setCorrect((prev) => prev.filter((c) => c !== removed));
  }

  function toggleCorrect(optText: string) {
    const clean = optText.trim();
    if (!clean) return;
    if (type === "mcq_multi") {
      setCorrect((prev) => (prev.includes(clean) ? prev.filter((x) => x !== clean) : [...prev, clean]));
    } else {
      setCorrect([clean]);
    }
  }

  async function save() {
    if (!prompt.trim()) return toast.error("Question prompt is required");
    if (isObjective) {
      if (filledOptions.length < 2) return toast.error("Add at least 2 options");
      const validCorrect = correct.filter((c) => filledOptions.includes(c));
      if (validCorrect.length === 0) return toast.error("Click the circle/checkbox to mark the correct answer");
    }
    setSaving(true);
    try {
      const payload = {
        ...(editing ? { id: editing.id } : { templateId: template.id }),
        sectionId: sectionId || null,
        type,
        topic: topic.trim() || "General",
        prompt: prompt.trim(),
        options: isObjective ? filledOptions : [],
        correctAnswers: isObjective ? correct.filter((c) => filledOptions.includes(c)) : [],
        marks: Math.max(0.5, Number(marks) || 1),
        negativeMarks: Math.max(0, Number(negativeMarks) || 0),
        partialMarking: type === "mcq_multi" ? partialMarking : false,
        explanation: explanation.trim(),
        minChars: Math.max(0, Number(minChars) || 0),
        maxChars: Math.max(50, Number(maxChars) || 5000),
        maxWords: Math.max(10, Number(maxWords) || 500),
      };
      await qfetch("/api/assessments/templates/questions", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      toast.success(editing ? "Question updated" : "Question added");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save question");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit Question" : "Add New Question"}</DialogTitle>
          <DialogDescription>
            Template: <strong>{template.name}</strong> · Click the selector beside an option to set the correct answer key.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Question Type</Label>
              <Select
                value={type}
                onValueChange={(v) => {
                  setType(v);
                  if (v !== "mcq_multi" && correct.length > 1) setCorrect(correct.slice(0, 1));
                }}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(QUESTION_TYPE_META).map(([k, m]) => (
                    <SelectItem key={k} value={k}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Section</Label>
              <Select value={sectionId} onValueChange={setSectionId}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select section" /></SelectTrigger>
                <SelectContent>
                  {template.sections.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Topic / Skill Tag</Label>
            <Input className="h-8 text-xs" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. GST, Ind AS, TDS" />
            <div className="flex flex-wrap gap-1">
              {CA_TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${
                    topic === t ? "border-primary bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Question Prompt *</Label>
            <Textarea
              rows={3}
              className="text-xs"
              placeholder="Write a clear, unambiguous question…"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          {isObjective ? (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Answer Options ({type === "mcq_multi" ? "Check all correct answers" : "Select the single correct answer"})
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() => setOptions((prev) => [...prev, ""])}
                >
                  <Plus className="mr-1 h-3 w-3" /> Add Option
                </Button>
              </div>
              <div className="space-y-2">
                {options.map((opt, idx) => {
                  const trimmed = opt.trim();
                  const isRight = trimmed.length > 0 && correct.includes(trimmed);
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-2 rounded-md border p-1.5 transition-colors ${
                        isRight ? "border-emerald-500/50 bg-emerald-500/5" : "bg-background"
                      }`}
                    >
                      <button
                        type="button"
                        title={isRight ? "Marked as correct" : "Mark as correct"}
                        onClick={() => toggleCorrect(opt)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-${type === "mcq_multi" ? "sm" : "full"} border text-[10px] font-bold transition-colors ${
                          isRight
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-muted-foreground/40 text-muted-foreground hover:border-emerald-500"
                        }`}
                      >
                        {isRight ? "✓" : String.fromCharCode(65 + idx)}
                      </button>
                      <Input
                        value={opt}
                        onChange={(e) => updateOption(idx, e.target.value)}
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        className="h-8 border-0 bg-transparent text-xs shadow-none focus-visible:ring-0"
                      />
                      {options.length > 2 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => removeOption(idx)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
              {correct.length > 0 && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Correct key: <strong>{correct.join(", ")}</strong>
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Min Characters</Label>
                <Input type="number" min={0} className="h-8 text-xs" value={minChars} onChange={(e) => setMinChars(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Max Characters</Label>
                <Input type="number" min={50} className="h-8 text-xs" value={maxChars} onChange={(e) => setMaxChars(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Max Words</Label>
                <Input type="number" min={10} className="h-8 text-xs" value={maxWords} onChange={(e) => setMaxWords(Number(e.target.value))} />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Marks *</Label>
              <Input type="number" min={0.5} step={0.5} className="h-8 text-xs" value={marks} onChange={(e) => setMarks(Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Negative Marks (wrong)</Label>
              <Input
                type="number"
                min={0}
                step={0.25}
                disabled={!isObjective}
                className="h-8 text-xs"
                value={isObjective ? negativeMarks : 0}
                onChange={(e) => setNegativeMarks(Number(e.target.value))}
              />
            </div>
            <div className="flex items-end pb-1">
              {type === "mcq_multi" && (
                <label className="flex items-center gap-2 text-xs">
                  <Switch checked={partialMarking} onCheckedChange={setPartialMarking} />
                  <span>Partial marking</span>
                </label>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Explanation / Marking Rubric (hidden during test)</Label>
            <Textarea
              rows={2}
              className="text-xs"
              placeholder={isObjective ? "Optional explanation shown to admin or after submission if enabled." : "Key points evaluators should look for when grading…"}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={saving} onClick={save}>
              {saving ? "Saving…" : editing ? "Save Changes" : "Add Question"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 2. CANDIDATE PREVIEW DIALOG
// =====================================================================
export function CandidatePreviewDialog({
  open,
  onOpenChange,
  template,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  template: StudioTemplate | null;
}) {
  const [idx, setIdx] = useState(0);
  const [revealKey, setRevealKey] = useState(false);
  const [mockAns, setMockAns] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (open) {
      setIdx(0);
      setRevealKey(false);
      setMockAns({});
    }
  }, [open, template?.id]);

  if (!template) return null;
  const qs = template.questions;
  const q = qs[idx];
  const secMap = new Map(template.sections.map((s) => [s.id, s.title]));
  const options = q ? safeParseArr(q.optionsJson) : [];
  const correct = q ? safeParseArr(q.correctAnswerJson) : [];
  const given = q ? mockAns[q.id] || [] : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-base">Candidate Preview — {template.name}</DialogTitle>
              <DialogDescription className="text-xs">
                Test the candidate flow before assigning. {qs.length} questions · {template.totalMarks} marks · {template.durationMinutes} min
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                <Clock className="mr-1 h-3 w-3" /> {String(template.durationMinutes).padStart(2, "0")}:00
              </Badge>
              <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => setRevealKey((v) => !v)}>
                {revealKey ? <EyeOff className="mr-1 h-3 w-3" /> : <Eye className="mr-1 h-3 w-3" />}
                {revealKey ? "Hide Key" : "Show Key"}
              </Button>
            </div>
          </div>
        </DialogHeader>

        {qs.length === 0 ? (
          <div className="rounded-lg border p-10 text-center text-xs text-muted-foreground">
            Add at least one question to preview the candidate assessment screen.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-4 md:col-span-3">
              <div className="space-y-3 rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary">Question {idx + 1} of {qs.length}</Badge>
                    <Badge variant="outline">{q.sectionId ? secMap.get(q.sectionId) || "General" : "General"}</Badge>
                    <Badge variant="outline">{q.topic}</Badge>
                  </div>
                  <span className="font-medium text-muted-foreground">
                    +{q.marks} marks {q.negativeMarks > 0 ? `/ -${q.negativeMarks} wrong` : ""}
                  </span>
                </div>

                <p className="text-sm font-medium leading-relaxed">{q.prompt}</p>

                {q.type === "mcq_single" && (
                  <div className="space-y-2">
                    {options.map((opt) => {
                      const selected = given.includes(opt);
                      const isKey = revealKey && correct.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setMockAns((p) => ({ ...p, [q.id]: [opt] }))}
                          className={`flex w-full items-center gap-2.5 rounded-lg border p-2.5 text-left text-xs transition-colors ${
                            isKey ? "border-emerald-500 bg-emerald-500/10" : selected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                          }`}
                        >
                          <span className={`h-4 w-4 rounded-full border-2 ${selected ? "border-primary bg-primary" : "border-muted-foreground/40"}`} />
                          <span>{opt}</span>
                          {isKey && <Badge className="ml-auto bg-emerald-600 text-[9px] text-white">Correct</Badge>}
                        </button>
                      );
                    })}
                  </div>
                )}

                {q.type === "mcq_multi" && (
                  <div className="space-y-2">
                    {options.map((opt) => {
                      const selected = given.includes(opt);
                      const isKey = revealKey && correct.includes(opt);
                      return (
                        <label
                          key={opt}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-xs ${
                            isKey ? "border-emerald-500 bg-emerald-500/10" : selected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                          }`}
                        >
                          <Checkbox
                            checked={selected}
                            onCheckedChange={(v) =>
                              setMockAns((p) => ({
                                ...p,
                                [q.id]: v ? [...(p[q.id] || []), opt] : (p[q.id] || []).filter((x) => x !== opt),
                              }))
                            }
                          />
                          <span>{opt}</span>
                          {isKey && <Badge className="ml-auto bg-emerald-600 text-[9px] text-white">Correct</Badge>}
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === "dropdown" && (
                  <div className="space-y-2">
                    <Select value={given[0] || ""} onValueChange={(v) => setMockAns((p) => ({ ...p, [q.id]: [v] }))}>
                      <SelectTrigger className="text-xs"><SelectValue placeholder="Choose an answer…" /></SelectTrigger>
                      <SelectContent>
                        {options.map((opt) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {revealKey && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">Correct Answer: <strong>{correct.join(", ")}</strong></p>
                    )}
                  </div>
                )}

                {q.type === "descriptive" && (
                  <div className="space-y-1.5">
                    <Textarea
                      rows={5}
                      className="text-xs"
                      placeholder="Type candidate answer here…"
                      value={given[0] || ""}
                      onChange={(e) => setMockAns((p) => ({ ...p, [q.id]: [e.target.value] }))}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Max {q.maxWords ?? 500} words · {q.maxChars ?? 5000} chars {q.minChars ? `(min ${q.minChars} chars)` : ""}
                    </p>
                  </div>
                )}

                {revealKey && q.explanation && (
                  <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <strong>Admin Note / Explanation:</strong> {q.explanation}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <Button variant="outline" size="sm" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)}>
                  <ChevronLeft className="mr-1 h-3.5 w-3.5" /> Previous
                </Button>
                <Button size="sm" disabled={idx === qs.length - 1} onClick={() => setIdx((i) => i + 1)}>
                  Next <ChevronRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
              <p className="text-xs font-semibold">Question Palette</p>
              <div className="grid grid-cols-5 gap-1.5">
                {qs.map((item, i) => {
                  const answered = (mockAns[item.id] || []).some((x) => x.trim().length > 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setIdx(i)}
                      className={`h-7 rounded border text-[11px] font-medium transition-colors ${
                        i === idx
                          ? "border-primary bg-primary text-primary-foreground"
                          : answered
                            ? "border-emerald-500 bg-emerald-500/15 text-emerald-700"
                            : "bg-background hover:bg-muted"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              <p className="pt-1 text-[10px] text-muted-foreground">
                Navigation: {template.allowNavigation === false ? "Sequential only" : "Free navigation"}
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 3. QUESTION BANK IMPORT DIALOG
// =====================================================================
type BankQuestion = StudioQuestion & {
  template: { id: string; name: string; department: string };
  section: { id: string; title: string } | null;
};

export function QuestionBankDialog({
  open,
  onOpenChange,
  template,
  onImported,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  template: StudioTemplate;
  onImported: () => void;
}) {
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [targetSection, setTargetSection] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected([]);
    setTargetSection(template.sections[0]?.id || "");
    qfetch<BankQuestion[]>(`/api/assessments/templates/questions?excludeTemplateId=${template.id}`)
      .then(setItems)
      .catch(() => setItems([]));
  }, [open, template.id, template.sections]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!q) return true;
      return item.prompt.toLowerCase().includes(q) || item.topic.toLowerCase().includes(q) || item.template.name.toLowerCase().includes(q);
    });
  }, [items, search, typeFilter]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Database className="h-4 w-4" /> Import from Question Bank</DialogTitle>
          <DialogDescription>Reuse questions from your other assessment templates (copied cleanly so originals remain untouched).</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input className="h-8 pl-8 text-xs" placeholder="Search question, topic, or source template…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {Object.entries(QUESTION_TYPE_META).map(([k, m]) => <SelectItem key={k} value={k}>{m.short}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={targetSection} onValueChange={setTargetSection}>
              <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Target section" /></SelectTrigger>
              <SelectContent>
                {template.sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-muted-foreground">No reusable questions found in other templates yet.</p>
            ) : (
              filtered.map((q) => (
                <label key={q.id} className="flex cursor-pointer items-start gap-2.5 p-3 hover:bg-muted/30">
                  <Checkbox
                    checked={selected.includes(q.id)}
                    onCheckedChange={(v) => setSelected((prev) => (v ? [...prev, q.id] : prev.filter((x) => x !== q.id)))}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium leading-snug">{q.prompt}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Badge variant="outline" className="text-[9px]">{QUESTION_TYPE_META[q.type]?.short || q.type}</Badge>
                      <span>{q.topic}</span> · <span>{q.marks} marks</span> · <span>From: {q.template.name}</span>
                    </div>
                  </div>
                </label>
              ))
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{selected.length} selected</span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                disabled={busy || selected.length === 0}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await qfetch<{ count: number }>("/api/assessments/templates/questions", {
                      method: "POST",
                      body: JSON.stringify({ action: "import_from_bank", templateId: template.id, sectionId: targetSection || null, questionIds: selected }),
                    });
                    toast.success(`Imported ${r.count} question(s)`);
                    onOpenChange(false);
                    onImported();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Import failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Import Selected ({selected.length})
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 4. CSV BULK IMPORT DIALOG
// =====================================================================
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const SAMPLE_CSV = `type,topic,prompt,options,correctAnswers,marks,negativeMarks,explanation
mcq_single,GST,"What is the due date for filing monthly GSTR-3B for regular taxpayers in Gujarat?","11th|18th|20th|25th","20th",2,0.5,"Regular taxpayers in Group 1 states file by 20th of next month."
mcq_multi,TDS,"Which sections relate to TDS on professional fees and rent?","Section 194J|Section 194I|Section 194A|Section 194Q","Section 194J|Section 194I",3,0,"194J covers professional fees; 194I covers rent."
dropdown,Audit,"Which CARO 2020 clause covers PPE & Intangible Assets?","Clause (i)|Clause (ii)|Clause (iii)|Clause (vii)","Clause (i)",2,0,"Clause (i) pertains to fixed assets/PPE."
descriptive,Ind AS,"Explain the 5-step revenue recognition model under Ind AS 115.","","",5,0,"Look for contract, POs, transaction price, allocation, recognition."`;

export function CsvImportDialog({
  open,
  onOpenChange,
  template,
  onImported,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  template: StudioTemplate;
  onImported: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [targetSection, setTargetSection] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setRaw("");
      setTargetSection(template.sections[0]?.id || "");
    }
  }, [open, template.sections]);

  const parsed = useMemo(() => {
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idxOf = (name: string) => header.indexOf(name.toLowerCase());
    return lines.slice(1).map((line, i) => {
      const cols = parseCsvLine(line);
      const get = (n: string) => (idxOf(n) >= 0 ? cols[idxOf(n)] || "" : "");
      const type = (get("type") || "mcq_single").toLowerCase();
      const prompt = get("prompt");
      const options = get("options").split("|").map((s) => s.trim()).filter(Boolean);
      const correctAnswers = get("correctanswers").split("|").map((s) => s.trim()).filter(Boolean);
      let error = "";
      if (!prompt) error = "Missing prompt";
      else if (type !== "descriptive" && options.length < 2) error = "Need ≥2 pipe-separated options";
      else if (type !== "descriptive" && correctAnswers.length === 0) error = "Missing correct answer";
      return {
        rowNum: i + 1,
        type,
        topic: get("topic") || "General",
        prompt,
        options,
        correctAnswers,
        marks: Number(get("marks")) || 2,
        negativeMarks: Number(get("negativemarks")) || 0,
        explanation: get("explanation"),
        error,
      };
    });
  }, [raw]);

  const validRows = parsed.filter((r) => !r.error);

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "assessment-questions-sample.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-4 w-4" /> Bulk Import Questions (CSV)</DialogTitle>
          <DialogDescription>Use pipe (<code>|</code>) to separate options and multiple correct answers.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 text-[11px]" onClick={downloadSample}>
                <Download className="mr-1 h-3.5 w-3.5" /> Sample CSV
              </Button>
              <label className="cursor-pointer">
                <span className="inline-flex h-8 items-center rounded-md border bg-background px-3 text-[11px] font-medium hover:bg-muted">
                  <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload .CSV
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setRaw(await file.text());
                  }}
                />
              </label>
            </div>
            <Select value={targetSection} onValueChange={setTargetSection}>
              <SelectTrigger className="h-8 w-48 text-xs"><SelectValue placeholder="Target section" /></SelectTrigger>
              <SelectContent>
                {template.sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <Textarea
            rows={5}
            className="font-mono text-[11px]"
            placeholder="Paste CSV rows here (with header row) or upload a .csv file…"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />

          {parsed.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-lg border">
              <table className="w-full text-[11px]">
                <thead className="border-b bg-muted/40 text-left">
                  <tr>
                    <th className="px-2.5 py-1.5">#</th>
                    <th className="px-2 py-1.5">Type</th>
                    <th className="px-2 py-1.5">Prompt</th>
                    <th className="px-2 py-1.5">Marks</th>
                    <th className="px-2.5 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {parsed.map((r) => (
                    <tr key={r.rowNum}>
                      <td className="px-2.5 py-1.5">{r.rowNum}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">{r.type}</td>
                      <td className="max-w-[260px] truncate px-2 py-1.5">{r.prompt}</td>
                      <td className="px-2 py-1.5">{r.marks}</td>
                      <td className="px-2.5 py-1.5">
                        {r.error ? (
                          <span className="inline-flex items-center gap-1 text-red-600"><AlertCircle className="h-3 w-3" /> {r.error}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-3 w-3" /> Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{validRows.length} valid / {parsed.length} parsed</span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                disabled={busy || validRows.length === 0}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await qfetch<{ count: number }>("/api/assessments/templates/questions", {
                      method: "POST",
                      body: JSON.stringify({
                        action: "bulk_import",
                        templateId: template.id,
                        sectionId: targetSection || null,
                        rows: validRows,
                      }),
                    });
                    toast.success(`Imported ${r.count} question(s)`);
                    onOpenChange(false);
                    onImported();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Bulk import failed");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Import {validRows.length} Question(s)
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
