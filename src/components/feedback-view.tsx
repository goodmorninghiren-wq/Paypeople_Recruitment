"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareQuote, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, MotionPage, PageHeader } from "@/components/design/primitives";
import { CardsSkeleton } from "@/components/design/skeletons";
import { apiClient, InterviewFeedback, SessionUser } from "@/lib/client";
import { RECOMMENDATION_STYLES } from "@/lib/constants";
import type { NavState } from "@/components/app-shell";

export function FeedbackView({ user, onNavigate }: { user: SessionUser; onNavigate: (nav: NavState) => void }) {
  const queryClient = useQueryClient();
  const { data: items = [], isLoading, isError, error, refetch } = useQuery<InterviewFeedback[]>({
    queryKey: ["feedback", user.organizationId],
    queryFn: () => apiClient.listFeedback(),
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
    gcTime: 15 * 60_000,
  });

  return (
    <MotionPage className="space-y-5">
      <PageHeader
        title="Interview Feedback"
        description="Consolidated structured evaluations, competency ratings, and panel recommendations."
      />

      {isLoading && items.length === 0 ? (
        <CardsSkeleton count={4} cols="md:grid-cols-2" />
      ) : isError && items.length === 0 ? (
        <ErrorState
          title="Could not load interview feedback"
          message={error instanceof Error ? error.message : "Failed to load feedback"}
          onRetry={() => refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={MessageSquareQuote}
          title="No interview feedback submitted yet"
          description="Open Interview Calendar to record interviewer scores, strengths, and hiring recommendations."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((f) => (
            <Card key={f.id} className="pp-card pp-card-hover">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">
                      <button
                        className="hover:text-primary hover:underline text-left"
                        onMouseEnter={() => {
                          const cid = f.interview?.application.candidate.id;
                          if (cid) {
                            void queryClient.prefetchQuery({
                              queryKey: ["candidate-detail", user.organizationId, cid],
                              queryFn: () => apiClient.getCandidate(cid),
                              staleTime: 2 * 60_000,
                            });
                          }
                        }}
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
                <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1.5">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-bold tabular-nums">{f.overallRating}/5</span>
                  <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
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
    </MotionPage>
  );
}
