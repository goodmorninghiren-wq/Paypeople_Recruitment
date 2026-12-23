"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flag,
  GripHorizontal,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Minimize2,
  Maximize2,
  Save,
  Wifi,
  WifiOff,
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

type CandidateQuestion = {
  id: string;
  sectionTitle: string;
  type: "mcq_single" | "mcq_multi" | "descriptive" | "dropdown";
  prompt: string;
  topic: string;
  options: string[];
  marks: number;
  maxWords: number;
  correctAnswers?: string[];
  explanation?: string;
};

type AssignmentMeta = {
  id: string;
  title: string;
  candidateName: string;
  jobTitle: string;
  orgName: string;
  orgLogo: string;
  scheduledDate: string;
  availableFrom: string;
  availableUntil: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
  enableCamera: boolean;
  enableMicrophone: boolean;
  allowNavigation: boolean;
  showRemainingTime: boolean;
  instructions: string;
  status: string;
  attemptsUsed: number;
  maxAttempts: number;
  activeAttemptId: string | null;
};

function fmtTime(sec: number) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export default function CandidateAssessmentPage() {
  const { token } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<"loading" | "login" | "dashboard" | "exam" | "result">("loading");
  const [linkMeta, setLinkMeta] = useState<{ title: string; orgName: string; orgLogo: string; status: string } | null>(null);
  const [assignment, setAssignment] = useState<AssignmentMeta | null>(null);

  // Login form
  const [tempLoginId, setTempLoginId] = useState("");
  const [tempPassword, setTempPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [agreeCheck, setAgreeCheck] = useState(false);

  // Attempt & Exam state
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [submissionRef, setSubmissionRef] = useState("");
  const [questions, setQuestions] = useState<CandidateQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [online, setOnline] = useState(true);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultData, setResultData] = useState<Record<string, unknown> | null>(null);
  const warnedRef = useRef<Set<number>>(new Set());

  // Camera & Mic self-view (local only, never uploaded/recorded!)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [camMinimized, setCamMinimized] = useState(false);
  const [camPos, setCamPos] = useState<{ x: number; y: number }>({ x: 20, y: 80 });
  const dragRef = useRef<{ dx: number; dy: number; dragging: boolean }>({ dx: 0, dy: 0, dragging: false });

  async function logActivity(eventType: string, detail: string) {
    try {
      await fetch("/api/assessment-portal/attempt", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "activity", eventType, detail }),
      });
    } catch {}
  }

  async function checkSession() {
    const res = await fetch(`/api/assessment-portal/auth?token=${encodeURIComponent(token)}`, { cache: "no-store" });
    const data = await res.json();
    if (!data.authenticated) {
      setLinkMeta(data.linkMeta || null);
      setPhase("login");
      return;
    }
    setAssignment(data.assignment);
    if (data.assignment.activeAttemptId || data.assignment.latestAttempt) {
      await loadAttempt();
    } else {
      setPhase("dashboard");
    }
  }

  async function loadAttempt() {
    const res = await fetch("/api/assessment-portal/attempt", { cache: "no-store" });
    const data = await res.json();
    if (!data.attempt) {
      setPhase("dashboard");
      return;
    }
    setAttemptId(data.attempt.id);
    setSubmissionRef(data.attempt.submissionRef);
    setQuestions(data.questions || []);
    setRemainingSec(data.attempt.remainingSeconds ?? 0);

    const aMap: Record<string, string[]> = {};
    const fMap: Record<string, boolean> = {};
    const vMap: Record<string, boolean> = {};
    for (const row of data.answers || []) {
      aMap[row.questionId] = row.answer || [];
      fMap[row.questionId] = Boolean(row.isFlagged);
      vMap[row.questionId] = Boolean(row.visited);
    }
    setAnswers(aMap);
    setFlagged(fMap);
    setVisited(vMap);

    if (data.attempt.status === "In Progress") {
      setPhase("exam");
    } else {
      setResultData(data.attempt.result || null);
      setPhase("result");
      stopMedia();
    }
  }

  useEffect(() => {
    checkSession().catch(() => setPhase("login"));
    const onOnline = () => setOnline(true);
    const onOffline = () => {
      setOnline(false);
      logActivity("network_offline", "Candidate went offline");
    };
    const onVis = () => {
      if (document.hidden && phase === "exam") logActivity("tab_hidden", "Browser tab hidden during assessment");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVis);
      stopMedia();
    };
  }, []);

  // Countdown tick (server-synced start value, auto-submit on 0)
  useEffect(() => {
    if (phase !== "exam") return;
    const t = setInterval(() => {
      setRemainingSec((prev) => {
        const next = Math.max(0, prev - 1);
        if ([600, 300, 60].includes(next) && !warnedRef.current.has(next)) {
          warnedRef.current.add(next);
          toast.warning(`${Math.round(next / 60)} minute(s) remaining!`);
        }
        if (next === 0 && attemptId) {
          void submitExam("time_expired");
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase, attemptId]);

  function stopMedia() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCamActive(false);
    setMicActive(false);
  }

  async function startMedia(wantCam: boolean, wantMic: boolean) {
    if (!wantCam && !wantMic) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: wantCam, audio: wantMic });
      streamRef.current = stream;
      setCamActive(wantCam && stream.getVideoTracks().length > 0);
      setMicActive(wantMic && stream.getAudioTracks().length > 0);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
    } catch {
      if (wantCam) logActivity("camera_denied", "Camera permission denied or device unavailable");
      if (wantMic) logActivity("mic_denied", "Microphone permission denied or device unavailable");
      toast.warning("Camera/microphone unavailable — you can still continue the assessment.");
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginBusy(true);
    try {
      const res = await fetch("/api/assessment-portal/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, tempLoginId, tempPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      await checkSession();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoginBusy(false);
    }
  }

  async function startExam() {
    try {
      if (assignment?.enableCamera || assignment?.enableMicrophone) {
        await startMedia(assignment.enableCamera, assignment.enableMicrophone);
      }
      const res = await fetch("/api/assessment-portal/attempt", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start assessment");
      await loadAttempt();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start");
    }
  }

  async function saveAnswer(questionId: string, ans: string[], nextFlag?: boolean) {
    if (!attemptId) return;
    setSaveState("saving");
    try {
      const res = await fetch("/api/assessment-portal/attempt", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId,
          questionId,
          answer: ans,
          isFlagged: nextFlag ?? flagged[questionId] ?? false,
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  async function submitExam(reason: "manual" | "time_expired" = "manual") {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/assessment-portal/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmitOpen(false);
      stopMedia();
      await loadAttempt();
      toast.success(`Submitted! Ref: ${data.submissionRef}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission error");
    } finally {
      setSubmitting(false);
    }
  }

  if (phase === "loading") {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  if (phase === "login") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-sky-50/40 to-background p-4 dark:from-slate-950">
        <Card className="w-full max-w-md shadow-xl">
          <CardHeader className="text-center space-y-2">
            <img src={linkMeta?.orgLogo || "/paypeople-logo.png"} alt="" className="mx-auto h-12 w-12 rounded-xl border bg-white object-contain p-0.5 shadow-sm" />
            <CardTitle className="text-lg font-bold">{linkMeta?.title || "Virtual Interview Assessment"}</CardTitle>
            <CardDescription className="text-xs">{linkMeta?.orgName || "paypeople recruitment"} · Sign in with your temporary credentials</CardDescription>
          </CardHeader>
          <CardContent>
            {linkMeta?.status === "Revoked" || linkMeta?.status === "Cancelled" ? (
              <p className="rounded-lg border border-red-500/30 bg-red-50/60 p-4 text-center text-xs text-red-700">
                This interview link has been cancelled or revoked. Please contact the recruiter.
              </p>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1">
                  <Label>Temporary Interview ID</Label>
                  <Input placeholder="INT-2026-000101" value={tempLoginId} onChange={(e) => setTempLoginId(e.target.value)} required autoFocus />
                </div>
                <div className="space-y-1">
                  <Label>Temporary Password</Label>
                  <Input type="password" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} required />
                </div>
                <Button type="submit" className="w-full" disabled={loginBusy}>
                  {loginBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
                  Enter Assessment Portal
                </Button>
                <p className="text-center text-[10px] text-muted-foreground">
                  This session only grants access to your assigned assessment.
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "dashboard" && assignment) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-2xl shadow-lg">
          <CardHeader>
            <div className="flex items-center gap-3">
              <img src={assignment.orgLogo || "/paypeople-logo.png"} alt="" className="h-10 w-10 rounded-lg border bg-white object-contain p-0.5" />
              <div>
                <CardTitle className="text-xl">{assignment.title}</CardTitle>
                <CardDescription>{assignment.orgName} · Welcome, {assignment.candidateName}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-4">
              <div><span className="text-muted-foreground">Duration</span><p className="font-bold">{assignment.durationMinutes} min</p></div>
              <div><span className="text-muted-foreground">Questions</span><p className="font-bold">{assignment.questionCount}</p></div>
              <div><span className="text-muted-foreground">Total Marks</span><p className="font-bold">{assignment.totalMarks}</p></div>
              <div><span className="text-muted-foreground">Status</span><p className="font-bold">{assignment.status}</p></div>
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-semibold">Instructions</p>
              <p className="whitespace-pre-line text-muted-foreground">{assignment.instructions || "Answer all questions carefully before the timer ends."}</p>
            </div>
            {(assignment.enableCamera || assignment.enableMicrophone) && (
              <div className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-50/50 p-3 text-xs text-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                <Camera className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Your browser will ask permission for a local <strong>camera/microphone self-view preview</strong>. Video is <strong>not</strong> recorded or uploaded.</span>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={agreeCheck} onCheckedChange={(v) => setAgreeCheck(Boolean(v))} />
              <span>I have read the instructions and understand the timer begins immediately on clicking Start Interview.</span>
            </label>
            <Button size="lg" className="w-full" disabled={!agreeCheck} onClick={startExam}>
              Start Interview
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "result") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-lg text-center shadow-lg">
          <CardHeader className="space-y-2">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <CardTitle className="text-xl">Assessment Submitted</CardTitle>
            <CardDescription className="font-mono text-xs">Reference: {submissionRef}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {resultData ? (
              <div className="rounded-lg border bg-muted/30 p-4 text-xs space-y-1.5">
                {"finalScore" in resultData && (
                  <p className="text-base font-bold">{String(resultData.finalScore)} / {String(resultData.totalPossibleMarks)} ({String(resultData.percentage)}%)</p>
                )}
                {"percentage" in resultData && !("finalScore" in resultData) && (
                  <p className="text-base font-bold">Score: {String(resultData.percentage)}%</p>
                )}
                <Badge variant="outline">{String(resultData.passStatus || resultData.evaluationStatus)}</Badge>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Thank you! Your responses have been safely recorded and our recruitment team will review them shortly.</p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // EXAM SCREEN
  const curQ = questions[currentIdx];
  const unanswered = questions.filter((q) => !(answers[q.id] || []).some((v) => v.trim().length > 0)).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3 shadow-xs">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold">{assignment?.title}</h1>
          <p className="text-[11px] text-muted-foreground">
            {assignment?.candidateName} · Question {currentIdx + 1} of {questions.length}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            {online ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-red-500" />}
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Save Failed" : ""}
          </span>
          {assignment?.showRemainingTime !== false && (
            <Badge
              variant="outline"
              className={`gap-1 font-mono text-sm ${remainingSec <= 300 ? "border-red-500 bg-red-50 text-red-700 animate-pulse" : ""}`}
            >
              <Clock className="h-3.5 w-3.5" /> {fmtTime(remainingSec)}
            </Badge>
          )}
          <Button size="sm" onClick={() => setSubmitOpen(true)}>Submit Interview</Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 p-4 lg:grid-cols-4">
        {/* Main Question Area */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="secondary" className="text-[11px]">{curQ?.sectionTitle} · {curQ?.topic}</Badge>
              <Badge variant="outline" className="text-[11px]">{curQ?.marks} marks</Badge>
            </div>
            <CardTitle className="mt-2 text-base leading-relaxed font-semibold">
              Q{currentIdx + 1}. {curQ?.prompt}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {curQ?.type === "mcq_single" && (
              <div className="space-y-2">
                {curQ.options.map((opt) => {
                  const selected = (answers[curQ.id] || [])[0] === opt;
                  return (
                    <label key={opt} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors ${selected ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}>
                      <input
                        type="radio"
                        name={curQ.id}
                        checked={selected}
                        onChange={() => {
                          const next = [opt];
                          setAnswers((p) => ({ ...p, [curQ.id]: next }));
                          void saveAnswer(curQ.id, next);
                        }}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {curQ?.type === "mcq_multi" && (
              <div className="space-y-2">
                {curQ.options.map((opt) => {
                  const cur = answers[curQ.id] || [];
                  const checked = cur.includes(opt);
                  return (
                    <label key={opt} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${checked ? "border-primary bg-primary/5" : "hover:bg-muted/40"}`}>
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          const next = v ? [...cur, opt] : cur.filter((x) => x !== opt);
                          setAnswers((p) => ({ ...p, [curQ.id]: next }));
                          void saveAnswer(curQ.id, next);
                        }}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {curQ?.type === "dropdown" && (
              <Select
                value={(answers[curQ.id] || [])[0] || ""}
                onValueChange={(v) => {
                  const next = [v];
                  setAnswers((p) => ({ ...p, [curQ.id]: next }));
                  void saveAnswer(curQ.id, next);
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose your answer…" /></SelectTrigger>
                <SelectContent>{curQ.options.map((opt) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}</SelectContent>
              </Select>
            )}

            {curQ?.type === "descriptive" && (
              <div className="space-y-1.5">
                <Textarea
                  rows={8}
                  placeholder="Type your detailed answer here…"
                  value={(answers[curQ.id] || [])[0] || ""}
                  onChange={(e) => setAnswers((p) => ({ ...p, [curQ.id]: [e.target.value] }))}
                  onBlur={() => void saveAnswer(curQ.id, answers[curQ.id] || [])}
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>{((answers[curQ.id] || [""])[0].trim().split(/\s+/).filter(Boolean).length)} words (limit: {curQ.maxWords})</span>
                  <span>Autosaves when you click Save or leave box</span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!assignment?.allowNavigation || currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (!curQ) return;
                    void saveAnswer(curQ.id, answers[curQ.id] || []);
                  }}
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" /> Save Answer
                </Button>
                <Button
                  variant={curQ && flagged[curQ.id] ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    if (!curQ) return;
                    const next = !flagged[curQ.id];
                    setFlagged((p) => ({ ...p, [curQ.id]: next }));
                    void saveAnswer(curQ.id, answers[curQ.id] || [], next);
                  }}
                >
                  <Flag className="mr-1.5 h-3.5 w-3.5" /> {curQ && flagged[curQ.id] ? "Flagged" : "Mark for Review"}
                </Button>
              </div>
              <Button
                size="sm"
                disabled={currentIdx >= questions.length - 1}
                onClick={() => {
                  if (curQ) void saveAnswer(curQ.id, answers[curQ.id] || []);
                  setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                }}
              >
                Next Question →
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Question Navigation Palette */}
        <Card className="h-fit">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Questions</CardTitle>
            <CardDescription className="text-[11px]">{questions.length - unanswered}/{questions.length} answered</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-5 gap-1.5">
            {questions.map((q, idx) => {
              const isAns = (answers[q.id] || []).some((v) => v.trim().length > 0);
              const isFlag = flagged[q.id];
              const isCur = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  disabled={!assignment?.allowNavigation && idx !== currentIdx}
                  onClick={() => {
                    setVisited((p) => ({ ...p, [q.id]: true }));
                    setCurrentIdx(idx);
                  }}
                  className={`h-8 rounded border text-xs font-semibold transition-colors ${
                    isCur ? "ring-2 ring-primary" : ""
                  } ${
                    isFlag ? "border-amber-500 bg-amber-100 text-amber-800"
                    : isAns ? "border-emerald-500 bg-emerald-100 text-emerald-800"
                    : visited[q.id] ? "bg-muted text-foreground"
                    : "bg-card text-muted-foreground"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </CardContent>
        </Card>
      </main>

      {/* Draggable Floating Camera Self-View Preview (local only — NOT recorded!) */}
      {(assignment?.enableCamera || assignment?.enableMicrophone) && (
        <div
          style={{ right: camPos.x, bottom: camPos.y }}
          className="fixed z-40 overflow-hidden rounded-xl border bg-slate-900 text-white shadow-2xl"
          onMouseMove={(e) => {
            if (!dragRef.current.dragging) return;
            setCamPos({
              x: Math.max(8, window.innerWidth - e.clientX - dragRef.current.dx),
              y: Math.max(8, window.innerHeight - e.clientY - dragRef.current.dy),
            });
          }}
          onMouseUp={() => { dragRef.current.dragging = false; }}
        >
          <div
            className="flex cursor-grab items-center justify-between gap-2 bg-slate-800 px-2 py-1 text-[10px]"
            onMouseDown={(e) => {
              dragRef.current = { dragging: true, dx: window.innerWidth - e.clientX - camPos.x, dy: window.innerHeight - e.clientY - camPos.y };
            }}
          >
            <span className="flex items-center gap-1">
              <GripHorizontal className="h-3 w-3 opacity-60" />
              {camActive ? <Camera className="h-3 w-3 text-emerald-400" /> : <CameraOff className="h-3 w-3 text-red-400" />}
              {micActive ? <Mic className="h-3 w-3 text-emerald-400" /> : <MicOff className="h-3 w-3 text-red-400" />}
              Self-view
            </span>
            <button onClick={() => setCamMinimized((m) => !m)} className="opacity-75 hover:opacity-100">
              {camMinimized ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
            </button>
          </div>
          {!camMinimized && (
            <video ref={videoRef} autoPlay muted playsInline className="h-28 w-40 object-cover bg-black" />
          )}
        </div>
      )}

      {/* Submit Confirmation Dialog */}
      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" /> Submit Virtual Interview?
            </DialogTitle>
            <DialogDescription>
              You have <strong>{unanswered}</strong> unanswered question(s). Once submitted, your attempt is locked and cannot be edited.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>Continue Answering</Button>
            <Button disabled={submitting} onClick={() => submitExam("manual")}>
              {submitting ? "Submitting…" : "Confirm Final Submit"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
