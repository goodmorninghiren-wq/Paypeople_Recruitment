import { notFound } from "next/navigation";
import { PortalEntry } from "@/components/portal-entry";
import { parseHrefToNav } from "@/lib/routes";

export default async function PortalCatchAllPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const spObj = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spObj)) {
    if (typeof v === "string") sp.set(k, v);
  }
  const pathname = `/${slug.join("/")}`;
  const nav = parseHrefToNav(pathname, sp.toString());
  if (!nav) notFound();

  return <PortalEntry initialNav={nav} />;
}
