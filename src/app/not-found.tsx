import { Briefcase, Home, SearchX, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md space-y-4 rounded-xl border bg-card p-8 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <SearchX className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Page Not Found (404)</h1>
        <p className="text-xs text-muted-foreground">
          The page you tried to open does not exist or may have been moved. Jump back into your recruitment workspace below.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button size="sm" asChild>
            <a href="/dashboard"><Home className="mr-1.5 h-3.5 w-3.5" /> Dashboard</a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href="/candidates"><Users className="mr-1.5 h-3.5 w-3.5" /> Candidates</a>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href="/jobs"><Briefcase className="mr-1.5 h-3.5 w-3.5" /> Jobs</a>
          </Button>
        </div>
      </div>
    </div>
  );
}
