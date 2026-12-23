"use client";

import { useEffect, useState } from "react";
import { Check, Download, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient, Candidate, CandidateDocument, DocCategory, SessionUser } from "@/lib/client";
import type { NavState } from "@/components/app-shell";

export function DocumentsView({ onNavigate }: { user: SessionUser; onNavigate: (nav: NavState) => void }) {
  const [docs, setDocs] = useState<CandidateDocument[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categories, setCategories] = useState<DocCategory[]>([]);
  const [catFilter, setCatFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [candidateId, setCandidateId] = useState("");
  const [category, setCategory] = useState("Resume");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);

  async function load() {
    const [d, c, cats] = await Promise.all([
      apiClient.listDocuments({ category: catFilter === "all" ? undefined : catFilter }),
      apiClient.listCandidates(),
      apiClient.listDocumentCategories(),
    ]);
    setDocs(d);
    setCandidates(c);
    setCategories(cats);
  }
  useEffect(() => { load(); }, [catFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Candidate Documents</h1>
          <p className="text-sm text-muted-foreground">Recruitment & joining document storage only — verify & selectively transfer to Employee Management.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Upload className="mr-1.5 h-4 w-4" /> Upload Document</Button>
      </div>

      <Select value={catFilter} onValueChange={setCatFilter}>
        <SelectTrigger className="w-64"><SelectValue placeholder="Filter category" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Categories</SelectItem>
          {categories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
        </SelectContent>
      </Select>

      <Card>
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
              {docs.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-sm text-muted-foreground">No recruitment documents uploaded yet.</td></tr>
              ) : (
                docs.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/30 text-xs">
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
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-emerald-600"
                          title="Verify"
                          onClick={async () => { await apiClient.updateDocument(d.id, { verificationStatus: "Verified" }); toast.success("Document verified"); load(); }}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-amber-600"
                          title="Reject"
                          onClick={async () => { await apiClient.updateDocument(d.id, { verificationStatus: "Rejected" }); toast.warning("Document marked rejected"); load(); }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-destructive"
                          onClick={async () => { await apiClient.deleteDocument(d.id); toast.success("Deleted"); load(); }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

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
                disabled={!candidateId || !file}
                onClick={async () => {
                  if (!file) return;
                  try {
                    await apiClient.uploadDocument(candidateId, category, file, remarks);
                    toast.success("Document uploaded");
                    setOpen(false);
                    setFile(null);
                    setRemarks("");
                    load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Upload failed");
                  }
                }}
              >
                Upload
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
