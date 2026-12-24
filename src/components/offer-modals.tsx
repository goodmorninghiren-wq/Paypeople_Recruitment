"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileBadge2,
  FileText,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiClient, type Application, type Offer, type OfferTemplate, type SessionUser } from "@/lib/client";

const OFFER_PLACEHOLDERS = [
  "{{candidateName}}",
  "{{designation}}",
  "{{department}}",
  "{{organizationName}}",
  "{{currency}}",
  "{{offeredCompensation}}",
  "{{joiningDate}}",
  "{{location}}",
  "{{reportingManager}}",
  "{{employmentTerms}}",
];

function renderPreviewText(tplText: string, vars: Record<string, string>) {
  return tplText.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

// =====================================================================
// 1. IMPROVED CREATE OFFER MODAL (SEARCH + TEMPLATE + LIVE LETTER + PDF EMAIL)
// =====================================================================
export function CreateOfferDialog({
  open,
  onOpenChange,
  user,
  apps,
  templates,
  prefillOffer,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  user: SessionUser;
  apps: Application[];
  templates: OfferTemplate[];
  prefillOffer?: Offer | null;
  onCreated: () => void;
}) {
  const defaultTpl = useMemo(() => templates.find((t) => t.isDefault) || templates[0] || null, [templates]);
  const [appSearch, setAppSearch] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [designation, setDesignation] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [offeredCompensation, setOfferedCompensation] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [reportingManager, setReportingManager] = useState("");
  const [employmentTerms, setEmploymentTerms] = useState("");
  const [status, setStatus] = useState("Draft");
  const [letterContent, setLetterContent] = useState("");
  const [letterEdited, setLetterEdited] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailNote, setEmailNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAppSearch("");
    setLetterEdited(false);
    setShowPreview(false);
    setEmailSubject("");
    setEmailNote("");
    if (prefillOffer) {
      setApplicationId(prefillOffer.applicationId);
      setTemplateId(prefillOffer.templateId || defaultTpl?.id || "");
      setDesignation(prefillOffer.designation);
      setCurrency(prefillOffer.currency || "INR");
      setOfferedCompensation(prefillOffer.offeredCompensation === "Restricted" ? "" : prefillOffer.offeredCompensation);
      setJoiningDate(prefillOffer.joiningDate || "");
      setExpiresAt(prefillOffer.expiresAt || "");
      setReportingManager(prefillOffer.reportingManager || "");
      setEmploymentTerms(prefillOffer.employmentTerms || "");
      setStatus("Draft");
      setSendEmail(false);
    } else {
      setApplicationId("");
      setTemplateId(defaultTpl?.id || "");
      setDesignation("");
      setCurrency("INR");
      setOfferedCompensation("");
      setJoiningDate("");
      setExpiresAt("");
      setReportingManager("");
      setEmploymentTerms(defaultTpl?.employmentTerms || "");
      setStatus("Draft");
      setSendEmail(false);
    }
  }, [open, prefillOffer, defaultTpl?.id, defaultTpl?.employmentTerms]);

  const selectedApp = useMemo(() => apps.find((a) => a.id === applicationId) || null, [apps, applicationId]);
  const selectedTpl = useMemo(() => templates.find((t) => t.id === templateId) || null, [templates, templateId]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return apps.filter((a) => {
      if (!q) return true;
      return (
        (a.candidate?.name || "").toLowerCase().includes(q) ||
        (a.candidate?.email || "").toLowerCase().includes(q) ||
        (a.job?.title || "").toLowerCase().includes(q)
      );
    });
  }, [apps, appSearch]);

  const computedLetter = useMemo(() => {
    const vars = {
      candidateName: selectedApp?.candidate?.name || "[Candidate Name]",
      designation: designation || selectedApp?.job?.title || "[Designation]",
      department: selectedApp?.job?.department || "General",
      organizationName: user.organizationName,
      currency,
      offeredCompensation: offeredCompensation || "TBD",
      joiningDate: joiningDate || "To be confirmed",
      location: selectedApp?.job?.location || "Onsite / Hybrid",
      reportingManager: reportingManager || "Hiring Manager",
      employmentTerms: employmentTerms || selectedTpl?.employmentTerms || "",
    };
    if (selectedTpl?.bodyHtml) {
      return renderPreviewText(selectedTpl.bodyHtml, vars);
    }
    return `Dear ${vars.candidateName},\n\nWe are pleased to offer you the position of ${vars.designation} (${vars.department}) at ${vars.organizationName}.\n\nAnnual Compensation: ${vars.currency} ${vars.offeredCompensation}\nProposed Joining Date: ${vars.joiningDate}\nReporting To: ${vars.reportingManager}\nLocation: ${vars.location}\n\nWe look forward to welcoming you to our team.\n\nWarm regards,\n${vars.organizationName}`;
  }, [selectedApp, selectedTpl, designation, currency, offeredCompensation, joiningDate, reportingManager, employmentTerms, user.organizationName]);

  useEffect(() => {
    if (!letterEdited) {
      setLetterContent(computedLetter);
    }
  }, [computedLetter, letterEdited]);

  async function submit() {
    if (!applicationId) return toast.error("Please select a candidate application");
    setSaving(true);
    try {
      const created = await apiClient.createOffer({
        applicationId,
        templateId: templateId || undefined,
        designation,
        currency,
        offeredCompensation,
        joiningDate,
        expiresAt,
        reportingManager,
        employmentTerms,
        status,
        letterContent,
        sendEmail,
        emailSubject: emailSubject.trim() || undefined,
        emailNote: emailNote.trim() || undefined,
      });
      if (sendEmail && created.emailStatus) {
        toast[created.emailStatus === "Sent" ? "success" : "warning"](
          `Offer v${created.version} saved · Email: ${created.emailStatus}`
        );
      } else {
        toast.success(`Offer letter v${created.version} created`);
      }
      onOpenChange(false);
      onCreated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create offer");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileBadge2 className="h-5 w-5 text-primary" />
            {prefillOffer ? `Create Revised Offer (v${prefillOffer.version + 1})` : "Create Offer Letter"}
          </DialogTitle>
          <DialogDescription>
            Choose a candidate &amp; offer template, customise the letter live, and optionally send it immediately with the PDF attached.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* 1. CANDIDATE & TEMPLATE */}
          <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              1. Candidate Application &amp; Offer Template
            </span>

            {!prefillOffer && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Filter applications by candidate name, email, or role…"
                    className="h-8 bg-background pl-8 text-xs"
                  />
                </div>
                <Select
                  value={applicationId}
                  onValueChange={(v) => {
                    const app = apps.find((a) => a.id === v);
                    setApplicationId(v);
                    if (app?.job?.title && !designation) setDesignation(app.job.title);
                  }}
                >
                  <SelectTrigger className="bg-background"><SelectValue placeholder="Select candidate & job position *" /></SelectTrigger>
                  <SelectContent>
                    {filteredApps.slice(0, 60).map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.candidate?.name} — {a.job?.title} [{a.stage}]
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {selectedApp && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
                <div>
                  <span className="font-semibold">{selectedApp.candidate?.name}</span>
                  <span className="ml-2 text-muted-foreground">{selectedApp.candidate?.email || "No email"}</span>
                </div>
                <Badge variant="outline" className="text-[10px]">{selectedApp.job?.title} · {selectedApp.stage}</Badge>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Offer Letter Template</Label>
                <Select
                  value={templateId || "none"}
                  onValueChange={(v) => {
                    const nextId = v === "none" ? "" : v;
                    setTemplateId(nextId);
                    const t = templates.find((x) => x.id === nextId);
                    if (t) {
                      if (t.designation && !designation) setDesignation(t.designation);
                      if (t.employmentTerms) setEmploymentTerms(t.employmentTerms);
                      setLetterEdited(false);
                    }
                  }}
                >
                  <SelectTrigger className="bg-background"><SelectValue placeholder="Select template" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Standard Default Letter</SelectItem>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name} {t.isDefault ? "(Default)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Initial Offer Status</Label>
                <Select value={status} onValueChange={(v) => { setStatus(v); setSendEmail(v === "Released"); }}>
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Draft">Save as Draft</SelectItem>
                    <SelectItem value="Pending Approval">Pending Approval</SelectItem>
                    <SelectItem value="Released">Release Immediately</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* 2. COMPENSATION & TERMS */}
          <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              2. Compensation, Dates &amp; Reporting
            </span>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1 space-y-1">
                <Label>Offered Designation *</Label>
                <Input className="bg-background" value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Article Assistant – GST" />
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (Rs.)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="AED">AED</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Annual CTC / Stipend *</Label>
                <Input className="bg-background" value={offeredCompensation} onChange={(e) => setOfferedCompensation(e.target.value)} placeholder="e.g. 6,50,000 LPA" />
              </div>
              <div className="space-y-1">
                <Label>Proposed Joining Date</Label>
                <Input type="date" className="bg-background" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Offer Expiry Date</Label>
                <Input type="date" className="bg-background" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Reporting Manager / Partner</Label>
                <Input className="bg-background" value={reportingManager} onChange={(e) => setReportingManager(e.target.value)} placeholder="e.g. CA Hiren Soni" />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Key Employment Terms</Label>
              <Textarea rows={2} className="bg-background text-xs" value={employmentTerms} onChange={(e) => setEmploymentTerms(e.target.value)} placeholder="Notice period, working hours, probation/articleship registration terms…" />
            </div>
          </div>

          {/* 3. LIVE CUSTOMISABLE LETTER */}
          <div className="space-y-2 rounded-xl border bg-muted/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                3. Customise Offer Letter Content {letterEdited && <Badge variant="outline" className="ml-1 text-[9px]">Customised</Badge>}
              </span>
              <div className="flex gap-1.5">
                {letterEdited && (
                  <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={() => { setLetterEdited(false); setLetterContent(computedLetter); }}>
                    <RotateCcw className="mr-1 h-3 w-3" /> Reset to Template
                  </Button>
                )}
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setShowPreview((v) => !v)}>
                  <Eye className="mr-1 h-3 w-3" /> {showPreview ? "Edit Text" : "Preview Letter"}
                </Button>
              </div>
            </div>

            {showPreview ? (
              <div className="max-h-56 overflow-y-auto rounded-lg border bg-white p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap shadow-inner">
                {letterContent}
              </div>
            ) : (
              <Textarea
                rows={7}
                className="bg-background font-sans text-xs leading-relaxed"
                value={letterContent}
                onChange={(e) => {
                  setLetterEdited(true);
                  setLetterContent(e.target.value);
                }}
              />
            )}
          </div>

          {/* 4. SEND EMAIL WITH PDF ATTACHMENT */}
          <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <div>
                  <p className="font-semibold">Send Offer Email with PDF Attachment</p>
                  <p className="text-[11px] text-muted-foreground">
                    Generates an executive PDF Offer Letter (`Offer-Letter-Name.pdf`) and emails it directly to {selectedApp?.candidate?.email || "the candidate"}.
                  </p>
                </div>
              </div>
              <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
            </div>
            {sendEmail && (
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <Input
                  className="h-8 bg-background text-xs"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder={`Subject: Offer Letter — ${designation || "Position"} at ${user.organizationName}`}
                />
                <Input
                  className="h-8 bg-background text-xs"
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="Optional intro note above letter…"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={saving || !applicationId} onClick={submit}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              {saving ? "Creating…" : sendEmail ? "Create Offer & Email PDF" : "Save Offer Letter"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 2. OFFER LETTER PREVIEW, EDIT & EMAIL PDF MODAL
// =====================================================================
export function OfferLetterPreviewDialog({
  offer,
  user,
  onClose,
  onUpdated,
}: {
  offer: Offer | null;
  user: SessionUser;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [letter, setLetter] = useState("");
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [attachPdf, setAttachPdf] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!offer) return;
    setLetter(
      offer.letterContent ||
        `Dear ${offer.candidate?.name},\n\nWe are pleased to offer you the position of ${offer.designation} at ${user.organizationName}.\n\nCompensation: ${offer.currency} ${offer.offeredCompensation}\nProposed Joining Date: ${offer.joiningDate || "TBD"}\nReporting Manager: ${offer.reportingManager || "TBD"}`
    );
    setSubject(`Offer Letter — ${offer.designation} at ${user.organizationName}`);
    setNote("");
    setAttachPdf(true);
    setEditing(false);
  }, [offer, user.organizationName]);

  if (!offer) return null;

  async function saveLetter() {
    if (!offer) return;
    setBusy(true);
    try {
      await apiClient.updateOffer(offer.id, { letterContent: letter });
      toast.success("Offer letter updated");
      setEditing(false);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  async function sendOfferEmailNow() {
    if (!offer) return;
    setBusy(true);
    try {
      const res = await apiClient.updateOffer(offer.id, {
        action: "send_email",
        emailSubject: subject,
        emailMessage: note,
        attachPdf,
        letterContent: letter,
      });
      toast[res.emailStatus === "Sent" ? "success" : "warning"](res.emailMessage || `Email status: ${res.emailStatus}`);
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(offer)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <FileText className="h-5 w-5 text-primary" />
                Offer Letter — {offer.candidate?.name} (v{offer.version})
              </DialogTitle>
              <DialogDescription className="text-xs">
                {offer.designation} · {offer.candidate?.email || "No email"} · Status: <strong>{offer.status}</strong>
              </DialogDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <a href={apiClient.offerPdfUrl(offer.id, false)} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline" className="h-8 text-xs">
                  <ExternalLink className="mr-1 h-3.5 w-3.5" /> View PDF
                </Button>
              </a>
              <a href={apiClient.offerPdfUrl(offer.id, true)}>
                <Button size="sm" variant="outline" className="h-8 text-xs">
                  <Download className="mr-1 h-3.5 w-3.5" /> Download PDF
                </Button>
              </a>
              <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={() => setEditing((v) => !v)}>
                <Edit3 className="mr-1 h-3.5 w-3.5" /> {editing ? "View Preview" : "Edit Text"}
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          {/* LETTERHEAD PREVIEW OR EDITOR */}
          {editing ? (
            <div className="space-y-2">
              <Textarea rows={11} className="font-sans text-xs leading-relaxed" value={letter} onChange={(e) => setLetter(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
                <Button size="sm" disabled={busy} onClick={saveLetter}>Save Changes</Button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border bg-white text-slate-800 shadow-xs">
              <div className="border-b-4 border-sky-500 bg-[#001f5b] px-5 py-4 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold">{user.organizationName}</p>
                    <p className="text-[11px] text-sky-200">Official Offer Letter · v{offer.version}</p>
                  </div>
                  <Badge className="bg-white/15 text-white hover:bg-white/20">{offer.status}</Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-b bg-slate-50 px-5 py-3 text-[11px] sm:grid-cols-4">
                <div><span className="text-slate-500">Designation</span><p className="font-semibold">{offer.designation}</p></div>
                <div><span className="text-slate-500">Compensation</span><p className="font-semibold">{offer.offeredCompensation === "Restricted" ? "Restricted" : `${offer.currency} ${offer.offeredCompensation}`}</p></div>
                <div><span className="text-slate-500">Joining Date</span><p className="font-semibold">{offer.joiningDate || "TBD"}</p></div>
                <div><span className="text-slate-500">Reporting Manager</span><p className="font-semibold">{offer.reportingManager || "TBD"}</p></div>
              </div>
              <div className="max-h-72 overflow-y-auto px-5 py-4 text-xs leading-relaxed whitespace-pre-wrap">
                {letter}
                {offer.employmentTerms && (
                  <div className="mt-4 border-t pt-3 text-[11px] text-slate-600">
                    <strong className="text-slate-800">Employment Terms:</strong>
                    <div className="mt-1">{offer.employmentTerms}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* EMAIL THIS OFFER LETTER WITH PDF */}
          <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <span className="font-semibold">Send Offer Letter Email to {offer.candidate?.email || "Candidate"}</span>
              </div>
              <label className="flex items-center gap-2 text-[11px]">
                <Switch checked={attachPdf} onCheckedChange={setAttachPdf} />
                <span>Attach PDF Offer Letter</span>
              </label>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Email Subject</Label>
                <Input className="h-8 bg-background text-xs" value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Intro Message (optional)</Label>
                <Input className="h-8 bg-background text-xs" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Congratulations! Please review and reply…" />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button disabled={busy || !offer.candidate?.email} onClick={sendOfferEmailNow}>
                <Send className="mr-1.5 h-3.5 w-3.5" />
                {busy ? "Sending Email…" : attachPdf ? "Send Email + PDF Attachment" : "Send Email"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// 3. ADMIN OFFER TEMPLATE STUDIO DIALOG (CREATE, EDIT, DEFAULT, DELETE)
// =====================================================================
export function OfferTemplateStudioDialog({
  open,
  onOpenChange,
  user,
  templates,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  user: SessionUser;
  templates: OfferTemplate[];
  onChanged: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string>("new");
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [employmentTerms, setEmploymentTerms] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadTemplateIntoForm = (tpl: OfferTemplate | null) => {
    if (!tpl) {
      setSelectedId("new");
      setName("");
      setDesignation("");
      setBodyHtml(
        `Dear {{candidateName}},\n\nWe are pleased to offer you the position of {{designation}} in the {{department}} team at {{organizationName}}.\n\nAnnual Compensation: {{currency}} {{offeredCompensation}}\nProposed Joining Date: {{joiningDate}}\nReporting To: {{reportingManager}}\nWork Location: {{location}}\n\nTerms & Conditions:\n{{employmentTerms}}\n\nPlease reply with your signed acceptance.\n\nWarm regards,\n{{organizationName}}`
      );
      setEmploymentTerms("Standard notice period of 30 days applies. Onboarding subject to document verification.");
      setIsDefault(templates.length === 0);
    } else {
      setSelectedId(tpl.id);
      setName(tpl.name);
      setDesignation(tpl.designation || "");
      setBodyHtml(tpl.bodyHtml);
      setEmploymentTerms(tpl.employmentTerms || "");
      setIsDefault(tpl.isDefault);
    }
    setPreviewMode(false);
  };

  useEffect(() => {
    if (!open) return;
    if (templates.length > 0) loadTemplateIntoForm(templates[0]);
    else loadTemplateIntoForm(null);
  }, [open]);

  const sampleRendered = useMemo(
    () =>
      renderPreviewText(bodyHtml, {
        candidateName: "Priya Mehta",
        designation: designation || "Article Assistant – Indirect Tax",
        department: "Indirect Tax (GST)",
        organizationName: user.organizationName,
        currency: "INR",
        offeredCompensation: "4,80,000 LPA",
        joiningDate: "2027-01-15",
        location: "Ahmedabad",
        reportingManager: "CA Hiren Soni",
        employmentTerms: employmentTerms || "30-day notice period.",
      }),
    [bodyHtml, designation, employmentTerms, user.organizationName]
  );

  async function saveTemplate() {
    if (!name.trim() || !bodyHtml.trim()) return toast.error("Template name and letter content are required");
    setBusy(true);
    try {
      if (selectedId === "new") {
        const created = await apiClient.createOfferTemplate({ name, designation, bodyHtml, employmentTerms, isDefault });
        toast.success("Offer template created");
        await onChanged();
        loadTemplateIntoForm(created);
      } else {
        const updated = await apiClient.updateOfferTemplate({ id: selectedId, name, designation, bodyHtml, employmentTerms, isDefault });
        toast.success("Offer template updated");
        await onChanged();
        loadTemplateIntoForm(updated);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save template");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTemplate(id: string) {
    setBusy(true);
    try {
      await apiClient.deleteOfferTemplate(id);
      toast.success("Offer template deleted");
      await onChanged();
      loadTemplateIntoForm(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete template");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5 text-primary" /> Admin Offer Letter Templates Studio
          </DialogTitle>
          <DialogDescription>
            Create, customise, preview, set default, or delete reusable offer templates with dynamic placeholders.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 text-xs md:grid-cols-3">
          {/* LEFT: TEMPLATE LIST */}
          <Card className="h-fit">
            <CardContent className="space-y-1.5 p-2.5">
              <Button size="sm" className="w-full justify-start text-xs" onClick={() => loadTemplateIntoForm(null)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> New Offer Template
              </Button>
              <div className="divide-y pt-1">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => loadTemplateIntoForm(t)}
                    className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors ${
                      selectedId === t.id ? "rounded-md bg-primary/10 font-semibold text-primary" : "hover:bg-muted/50"
                    }`}
                  >
                    <span className="truncate">{t.name}</span>
                    {t.isDefault && (
                      <Badge variant="outline" className="shrink-0 text-[9px]">
                        <Star className="mr-0.5 h-2.5 w-2.5 fill-amber-400 text-amber-500" /> Default
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* RIGHT: EDITOR */}
          <div className="space-y-3 md:col-span-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Template Name *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CA Articleship Offer Letter" />
              </div>
              <div className="space-y-1">
                <Label>Default Designation (optional)</Label>
                <Input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Article Assistant" />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Dynamic Placeholders (click to insert)</Label>
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setPreviewMode((v) => !v)}>
                  <Eye className="mr-1 h-3 w-3" /> {previewMode ? "Edit Template" : "Live Sample Preview"}
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                {OFFER_PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => {
                      setBodyHtml((p) => (p.endsWith(" ") || p.endsWith("\n") || !p ? `${p}${ph}` : `${p} ${ph}`));
                      toast.success(`Inserted ${ph}`);
                    }}
                    className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] hover:border-primary hover:text-primary"
                  >
                    {ph}
                  </button>
                ))}
              </div>
            </div>

            {previewMode ? (
              <div className="max-h-60 overflow-y-auto rounded-lg border bg-white p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                {sampleRendered}
              </div>
            ) : (
              <Textarea rows={8} className="font-mono text-[11px] leading-relaxed" value={bodyHtml} onChange={(e) => setBodyHtml(e.target.value)} />
            )}

            <div className="space-y-1">
              <Label>Default Employment Terms</Label>
              <Textarea rows={2} className="text-xs" value={employmentTerms} onChange={(e) => setEmploymentTerms(e.target.value)} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <Switch checked={isDefault} onCheckedChange={setIsDefault} />
                <span>Set as organisation default template</span>
              </label>

              <div className="flex gap-2">
                {selectedId !== "new" && (
                  <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => deleteTemplate(selectedId)}>
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
                  </Button>
                )}
                <Button size="sm" disabled={busy} onClick={saveTemplate}>
                  <Check className="mr-1 h-3.5 w-3.5" /> {busy ? "Saving…" : selectedId === "new" ? "Create Template" : "Save Template"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
