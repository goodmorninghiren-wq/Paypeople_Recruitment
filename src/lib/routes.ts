// paypeople recruitment — Real URL Route Mapper (browser + server safe)
// Maps NavState <-> clean shareable App Router paths with query tabs.

export type NavState =
  | { view: "dashboard" }
  | { view: "jobs"; quickCreate?: boolean }
  | { view: "job-detail"; jobId: string }
  | { view: "candidates"; quickCreate?: boolean }
  | { view: "candidate-detail"; candidateId: string }
  | { view: "applications"; focusApplicationId?: string }
  | { view: "pipeline" }
  | { view: "interviews"; quickCreate?: boolean; tab?: "schedule" | "feedback" }
  | { view: "assessments" }
  | { view: "feedback" }
  | { view: "offers"; quickCreate?: boolean; tab?: "offers" | "joining" }
  | { view: "joining" }
  | { view: "documents" }
  | { view: "integrations"; tab?: string }
  | { view: "developer" }
  | { view: "reports"; tab?: string }
  | { view: "settings"; tab?: string };

export function navToHref(nav: NavState): string {
  switch (nav.view) {
    case "dashboard":
      return "/dashboard";
    case "jobs":
      return nav.quickCreate ? "/jobs?new=1" : "/jobs";
    case "job-detail":
      return `/jobs/${encodeURIComponent(nav.jobId)}`;
    case "candidates":
      return nav.quickCreate ? "/candidates?new=1" : "/candidates";
    case "candidate-detail":
      return `/candidates/${encodeURIComponent(nav.candidateId)}`;
    case "applications":
      return nav.focusApplicationId
        ? `/applications?focus=${encodeURIComponent(nav.focusApplicationId)}`
        : "/applications";
    case "pipeline":
      return "/pipeline";
    case "interviews": {
      const sp = new URLSearchParams();
      if (nav.tab && nav.tab !== "schedule") sp.set("tab", nav.tab);
      if (nav.quickCreate) sp.set("new", "1");
      const q = sp.toString();
      return q ? `/interviews?${q}` : "/interviews";
    }
    case "feedback":
      return "/interviews?tab=feedback";
    case "assessments":
      return "/assessments";
    case "offers": {
      const sp = new URLSearchParams();
      if (nav.tab && nav.tab !== "offers") sp.set("tab", nav.tab);
      if (nav.quickCreate) sp.set("new", "1");
      const q = sp.toString();
      return q ? `/offers?${q}` : "/offers";
    }
    case "joining":
      return "/offers?tab=joining";
    case "documents":
      return "/documents";
    case "integrations":
      return nav.tab ? `/integrations?tab=${encodeURIComponent(nav.tab)}` : "/integrations";
    case "developer":
      return "/developer";
    case "reports":
      return nav.tab ? `/reports?tab=${encodeURIComponent(nav.tab)}` : "/reports";
    case "settings":
      return nav.tab ? `/settings?tab=${encodeURIComponent(nav.tab)}` : "/settings";
  }
}

export function parseHrefToNav(pathname: string, search = ""): NavState | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const parts = clean.split("/").filter(Boolean);

  if (parts.length === 0 || (parts.length === 1 && parts[0] === "dashboard")) {
    return { view: "dashboard" };
  }

  const first = parts[0];
  const second = parts[1];

  if (first === "jobs") {
    if (second && parts.length === 2) return { view: "job-detail", jobId: decodeURIComponent(second) };
    if (parts.length === 1) return { view: "jobs", quickCreate: sp.get("new") === "1" };
    return null;
  }
  if (first === "candidates") {
    if (second && parts.length === 2) return { view: "candidate-detail", candidateId: decodeURIComponent(second) };
    if (parts.length === 1) return { view: "candidates", quickCreate: sp.get("new") === "1" };
    return null;
  }
  if (parts.length === 1) {
    if (first === "pipeline") return { view: "pipeline" };
    if (first === "applications") return { view: "applications", focusApplicationId: sp.get("focus") || undefined };
    if (first === "interviews") {
      return {
        view: "interviews",
        tab: sp.get("tab") === "feedback" ? "feedback" : "schedule",
        quickCreate: sp.get("new") === "1",
      };
    }
    if (first === "feedback") return { view: "interviews", tab: "feedback" };
    if (first === "assessments") return { view: "assessments" };
    if (first === "offers") {
      return {
        view: "offers",
        tab: sp.get("tab") === "joining" ? "joining" : "offers",
        quickCreate: sp.get("new") === "1",
      };
    }
    if (first === "joining") return { view: "offers", tab: "joining" };
    if (first === "documents") return { view: "documents" };
    if (first === "integrations") return { view: "integrations", tab: sp.get("tab") || undefined };
    if (first === "developer" || first === "api-portal") return { view: "developer" };
    if (first === "reports") return { view: "reports", tab: sp.get("tab") || undefined };
    if (first === "settings") return { view: "settings", tab: sp.get("tab") || undefined };
  }

  return null;
}
