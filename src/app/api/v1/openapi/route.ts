import { buildOpenApiSpec } from "@/lib/openapi";

export const GET = async (req: Request) => {
  const origin = new URL(req.url).origin;
  return Response.json(buildOpenApiSpec(origin), {
    headers: { "Cache-Control": "no-store" },
  });
};
