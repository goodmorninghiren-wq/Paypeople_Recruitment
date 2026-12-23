"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient, InterviewFeedback, SessionUser } from "@/lib/client";
import { RECOMMENDATION_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function FeedbackView({ onNavigate }: { user: SessionUser; onNavigate: (nav: NavState) => void }) {
  const [items, setItems] = useState<InterviewFeedback[]>([]);

  useEffect(() => {
    apiClient.listFeedback().then(setItems).catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Interview Feedback</h1>
        <p className="text-sm text-muted-foreground">Consolidated structured evaluations, ratings, and interviewer recommendations.</p>
      </div>

      {items.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No interview feedback submitted yet. Open Interview Calendar to evaluate a candidate.</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((f) => (
            <Card key={f.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">
                      <button
                        className="hover:text-primary hover:underline"
                        onClick={() => f.interview && onNavigate({ view: "candidate-detail", candidateId: f.interview.application.candidate.id })}
                      >
                        {f.interview?.application.candidate.name}
                      </button>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {f.interview?.application.job.title} · {f.interview?.roundName} · by {f.interviewerName}
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className={`text-[10px] ${RECOMMENDATION_STYLES[f.recommendation] || ""}`}>
                    {f.recommendation}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center gap-1.5 rounded-md bg-muted/40 px-2.5 py-1.5">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-bold">{f.overallRating}/5</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    Tech {f.technicalScore} · Comm {f.communicationScore} · PS {f.problemSolvingScore} · Exp {f.experienceScore} · Skills {f.skillsScore}
                  </span>
                </div>
                {f.strengths && <div><span className="font-semibold">Strengths:</span> {f.strengths}</div>}
                {f.weaknesses && <div><span className="font-semibold">Concerns:</span> {f.weaknesses}</div>}
                {f.comments && <p className="text-muted-foreground">{f.comments}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
