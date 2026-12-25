import type { QueryClient } from "@tanstack/react-query";
import { apiClient, type SessionUser } from "@/lib/client";
import type { NavState } from "@/lib/routes";

async function jsonFetch<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

const DEFAULT_CANDIDATE_PARAMS = {
  q: undefined,
  source: undefined,
  location: undefined,
  hasResume: undefined,
  page: 1,
  pageSize: 50,
} as const;

const DEFAULT_INTERVIEW_KEY_FILTERS = {
  q: "",
  statusFilter: "upcoming",
  typeFilter: "all",
  interviewerFilter: "all",
  dateFrom: "",
  dateTo: "",
  page: 1,
  pageSize: 50,
} as const;

const DEFAULT_DASHBOARD_FILTERS = {
  from: "",
  to: "",
  department: "",
  jobId: "",
  recruiterId: "",
  source: "",
  status: "",
} as const;

const STALE_TIME = 2 * 60_000;

/** Preload route JS chunk + seed React Query cache for a specific navigation target (on hover/focus or click). */
export async function prefetchNavTarget(
  queryClient: QueryClient,
  user: SessionUser,
  view: NavState["view"]
): Promise<void> {
  const orgId = user.organizationId;

  switch (view) {
    case "dashboard": {
      void import("@/components/dashboard-view");
      await queryClient.prefetchQuery({
        queryKey: ["dashboard", orgId, DEFAULT_DASHBOARD_FILTERS],
        queryFn: () => apiClient.dashboard({}),
        staleTime: STALE_TIME,
      });
      break;
    }

    case "pipeline":
    case "applications": {
      void import("@/components/applications-view");
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ["pipeline-stages"],
          queryFn: () => apiClient.listPipelineStages(),
          staleTime: 5 * 60_000,
        }),
        queryClient.prefetchQuery({
          queryKey: ["applications", "compact"],
          queryFn: () => apiClient.listApplications({ compact: true }),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["jobs"],
          queryFn: () => apiClient.listJobs(),
          staleTime: 5 * 60_000,
        }),
      ]);
      break;
    }

    case "candidates":
    case "candidate-detail": {
      void import("@/components/candidates-view");
      await queryClient.prefetchQuery({
        queryKey: ["candidates", DEFAULT_CANDIDATE_PARAMS],
        queryFn: () => apiClient.listCandidatesPage(DEFAULT_CANDIDATE_PARAMS),
        staleTime: STALE_TIME,
      });
      break;
    }

    case "jobs":
    case "job-detail": {
      void import("@/components/jobs-view");
      await queryClient.prefetchQuery({
        queryKey: ["jobs", "org"],
        queryFn: () => apiClient.listJobs(),
        staleTime: STALE_TIME,
      });
      break;
    }

    case "interviews":
    case "feedback": {
      void import("@/components/interviews-view");
      void import("@/components/feedback-view");
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ["interviews", orgId, DEFAULT_INTERVIEW_KEY_FILTERS],
          queryFn: () => apiClient.listInterviewsPage({ status: "upcoming", page: 1, pageSize: 50 }),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["feedback", orgId],
          queryFn: () => apiClient.listFeedback(),
          staleTime: STALE_TIME,
        }),
      ]);
      break;
    }

    case "assessments": {
      void import("@/components/assessments-view");
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ["assessment-templates", orgId],
          queryFn: () => jsonFetch("/api/assessments/templates"),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["assessment-assignments", orgId],
          queryFn: () => jsonFetch("/api/assessments/assignments"),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["assessment-evaluations", orgId],
          queryFn: () => jsonFetch("/api/assessments/evaluations"),
          staleTime: STALE_TIME,
        }),
      ]);
      break;
    }

    case "offers":
    case "joining": {
      void import("@/components/offers-view");
      void import("@/components/joining-view");
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ["offers", orgId],
          queryFn: () => apiClient.listOffers(),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["offer-templates", orgId],
          queryFn: () => apiClient.listOfferTemplates(),
          staleTime: 5 * 60_000,
        }),
        queryClient.prefetchQuery({
          queryKey: ["joining", orgId],
          queryFn: () => apiClient.listJoining(),
          staleTime: STALE_TIME,
        }),
      ]);
      break;
    }

    case "reports": {
      void import("@/components/reports-view");
      await queryClient.prefetchQuery({
        queryKey: ["report", orgId, "position_wise", "", ""],
        queryFn: () => apiClient.getReport("position_wise", {}),
        staleTime: STALE_TIME,
      });
      break;
    }

    case "documents": {
      void import("@/components/documents-view");
      await Promise.allSettled([
        queryClient.prefetchQuery({
          queryKey: ["documents", orgId, "all"],
          queryFn: () => apiClient.listDocuments({}),
          staleTime: STALE_TIME,
        }),
        queryClient.prefetchQuery({
          queryKey: ["document-categories", orgId],
          queryFn: () => apiClient.listDocumentCategories(),
          staleTime: 5 * 60_000,
        }),
      ]);
      break;
    }

    case "integrations": {
      void import("@/components/integrations-view");
      await queryClient.prefetchQuery({
        queryKey: ["integrations-configs", orgId],
        queryFn: () => apiClient.listIntegrations(),
        staleTime: STALE_TIME,
      });
      break;
    }

    case "developer": {
      if (["ORG_ADMIN", "SUPER_ADMIN"].includes(user.role)) {
        void import("@/components/developer-portal-view");
        await queryClient.prefetchQuery({
          queryKey: ["dev-overview", orgId],
          queryFn: () => jsonFetch("/api/developer/overview"),
          staleTime: 60_000,
        });
      }
      break;
    }

    case "settings": {
      void import("@/components/settings-view");
      await queryClient.prefetchQuery({
        queryKey: ["meta", "organization", orgId],
        queryFn: () => apiClient.getOrganization(),
        staleTime: 5 * 60_000,
      });
      break;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gradually warms the highest-traffic views in small waves right after login so first-time
 * tab clicks render instantly without bursting Supabase's connection pool.
 * Returns a cancel function called on unmount/logout.
 */
export function startGradualPostLoginWarmup(
  queryClient: QueryClient,
  user: SessionUser,
  initialView: NavState["view"]
): () => void {
  let cancelled = false;

  // Respect Save-Data / constrained mobile networks
  const nav = typeof navigator !== "undefined" ? (navigator as Navigator & { connection?: { saveData?: boolean } }) : null;
  if (nav?.connection?.saveData) {
    return () => {
      cancelled = true;
    };
  }

  // Ordered by day-to-day recruiter frequency; skip whichever tab just loaded initially
  const waveOrder: NavState["view"][][] = [
    ["pipeline", "candidates"],
    ["jobs", "interviews"],
    ["offers", "assessments"],
    ["dashboard", "reports", "settings"],
  ];
  const waves = waveOrder
    .map((wave) => wave.filter((v) => v !== initialView))
    .filter((w) => w.length > 0);

  void (async () => {
    // Let initial view & auth finish cleanly first
    await sleep(650);
    for (const wave of waves) {
      if (cancelled) return;
      await Promise.allSettled(wave.map((view) => prefetchNavTarget(queryClient, user, view)));
      if (cancelled) return;
      await sleep(300);
    }
  })();

  return () => {
    cancelled = true;
  };
}
