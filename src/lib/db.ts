import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Normalizes Supabase / Postgres URLs for serverless & high-concurrency runtime:
 * - Upgrades Supabase Session Pooler (:5432, hard limit 15 clients) -> Transaction Pooler (:6543)
 *   so Vercel serverless functions never hit EMAXCONNSESSION.
 * - Ensures pgbouncer=true (disables prepared statements in transaction mode) and bounds connection_limit.
 */
function buildRuntimeDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw || !raw.startsWith("postgres")) return raw;

  try {
    const url = new URL(raw);
    const isSupabasePooler = url.hostname.endsWith(".pooler.supabase.com");

    if (isSupabasePooler && (url.port === "" || url.port === "5432")) {
      url.port = "6543";
    }

    if (isSupabasePooler || url.port === "6543") {
      if (!url.searchParams.has("pgbouncer")) {
        url.searchParams.set("pgbouncer", "true");
      }
    }

    if (!url.searchParams.has("connection_limit")) {
      url.searchParams.set("connection_limit", process.env.VERCEL ? "1" : "3");
    }
    if (!url.searchParams.has("pool_timeout")) {
      url.searchParams.set("pool_timeout", "20");
    }
    if (!url.searchParams.has("sslmode")) {
      url.searchParams.set("sslmode", "require");
    }

    return url.toString();
  } catch {
    return raw;
  }
}

const runtimeUrl = buildRuntimeDatabaseUrl();

export const db =
  globalForPrisma.prisma ??
  new PrismaClient(
    runtimeUrl
      ? { datasources: { db: { url: runtimeUrl } } }
      : undefined
  );

// Reuse the singleton across warm serverless invocations as well as local dev HMR
globalForPrisma.prisma = db;
