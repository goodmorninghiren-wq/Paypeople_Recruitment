"use client";

import { useEffect, useState } from "react";
import { Check, Download, FileText, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, MotionPage, PageHeader } from "@/components/design/primitives";
import { TableSkeleton } from "@/components/design/skeletons";
import { apiClient, Candidate, CandidateDocument, DocCategory, SessionUser } from "@/lib/client";
import type { NavState } from "@/components/app-shell";

export function DocumentsView({ onNavigate }: { user: SessionUser; onNavigate: (nav: NavState) => void }) {
  const [docs, setDocs] = useState<CandidateDocument[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categories, setCategories] = useState<DocCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [candidateId, setCandidateId] = useState("");
  const [category, setCategory] = useState("Resume");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [d, c, cats] = await Promise.all([
        apiClient.listDocuments({ category: catFilter === "all" ? undefined : catFilter }),
        apiClient.listCandidates(),
        apiClient.listDocumentCategories(),
      ]);
      setDocs(d);
      setCandidates(c);
      setCategories(cats);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [catFilter]);

  async function updateStatusInstant(id: string, verificationStatus: "Verified" | "Rejected") {
    const prev = docs;
    setDocs((cur) => cur.map((d) => (d.id === id ? { ...d, verificationStatus } : d)));
    if (verificationStatus === "Verified") toast.success("Document verified");
    else toast.warning("Document marked rejected");
    try {
      await apiClient.updateDocument(id, { verificationStatus });
    } catch (err) {
      setDocs(prev);
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function deleteInstant(id: string) {
    const prev = docs;
    setDocs((cur) => cur.filter((d) => d.id !== id));
    toast.success("Document deleted");
    try {
      await apiClient.deleteDocument(id);
    } catch (err) {
      setDocs(prev);
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Candidate Documents"
        description="Recruitment & joining document storage — verify & selectively transfer to Employee Management."
        actions={
          <Button className="bg-[#2563EB] hover:bg-[#1E3A8A]" onClick={() => setOpen(true)}>
            <Upload className="mr-1.5 h-4 w-4" /> Upload Document
          </Button>
        }
      />

      <FilterBar className="flex items-center gap-2">
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-64 h-8 text-xs"><SelectValue placeholder="Filter category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </FilterBar>

      {loading && docs.length === 0 ? (
        <TableSkeleton rows={6} cols={6} />
      ) : loadError && docs.length === 0 ? (
        <ErrorState title="Could not load documents" message={loadError} onRetry={load} />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No recruitment documents uploaded yet"
          description="Upload candidate certificates, identity documents, or signed letters to verify them here."
          action={<Button size="sm" variant="outline" onClick={() => setOpen(true)}>Upload Document</Button>}
        />
      ) : (
        <Card className="pp-card overflow-hidden">
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Candidate</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">File</th>
                  <th className="px-3 py-2.5 font-medium">Uploaded</th>
                  <th className="px-3 py-2.5 font-medium">Verification</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/30 text-xs transition-colors">
                    <td className="px-4 py-2.5">
                      <button className="font-medium hover:text-primary hover:underline" onClick={() => onNavigate({ view: "candidate-detail", candidateId: d.candidateId })}>
                        {d.candidate?.name}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">{d.category}</td>
                    <td className="px-3 py-2.5 font-medium">{d.fileName} <span className="text-muted-foreground">(v{d.version})</span></td>
                    <td className="px-3 py-2.5 text-muted-foreground">{new Date(d.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="text-[10px]">{d.verificationStatus}</Badge>
                      {d.verifiedByName && <div className="text-[10px] text-muted-foreground">by {d.verifiedByName}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <a href={apiClient.documentDownloadUrl(d.id)}>
                          <Button size="sm" variant="ghost" className="h-7 px-2"><Download className="h-3.5 w-3.5" /></Button>
                        </a>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-emerald-600" title="Verify" onClick={() => updateStatusInstant(d.id, "Verified")}>
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-amber-600" title="Reject" onClick={() => updateStatusInstant(d.id, "Rejected")}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteInstant(d.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Upload Recruitment Document</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Candidate *</Label>
              <Select value={candidateId} onValueChange={setCandidateId}>
                <SelectTrigger><SelectValue placeholder="Select candidate" /></SelectTrigger>
                <SelectContent>{candidates.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>File (PDF/DOC/DOCX/Images, max 10MB)</Label><Input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
            <div className="space-y-1"><Label>Remarks</Label><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                disabled={!candidateId || !file || uploading}
                onClick={async () => {
                  if (!file) return;
                  setUploading(true);
                  try {
                    await apiClient.uploadDocument(candidateId, category, file, remarks);
                    toast.success("Document uploaded");
                    setOpen(false);
                    setFile(null);
                    setRemarks("");
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Upload failed");
                  } finally {
                    setUploading(false);
                  }
                }}
              >
                {uploading ? "Uploading…" : "Upload"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </MotionPage>
  );
}
