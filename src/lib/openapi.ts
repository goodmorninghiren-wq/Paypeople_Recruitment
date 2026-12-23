// paypeople recruitment — OpenAPI 3.1 Specification Generator
// Powered by the shared src/lib/api-docs-catalog.ts single source of truth.

import { API_DOCS_ENDPOINTS, type ApiDocEndpoint } from "@/lib/api-docs-catalog";
import { API_SCOPES, WEBHOOK_EVENTS } from "@/lib/developer-constants";

function buildOperation(ep: ApiDocEndpoint) {
  const parameters = (ep.params || [])
    .filter((p) => p.in === "path" || p.in === "query")
    .map((p) => ({
      name: p.name,
      in: p.in,
      required: Boolean(p.required),
      description: p.description,
      schema: {
        type: p.type.includes("integer") ? "integer" : "string",
        ...(p.example ? { example: p.example } : {}),
      },
    }));

  const bodyParams = (ep.params || []).filter((p) => p.in === "body");
  const requestBody =
    ep.method !== "GET" && (bodyParams.length > 0 || ep.requestExample)
      ? {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: bodyParams.filter((p) => p.required).map((p) => p.name),
                properties: Object.fromEntries(
                  bodyParams.map((p) => [
                    p.name,
                    {
                      description: p.description,
                      ...(p.type === "boolean"
                        ? { type: "boolean" }
                        : p.type === "integer"
                          ? { type: "integer" }
                          : p.type.startsWith("string[]")
                            ? { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }] }
                            : { type: "string" }),
                    },
                  ])
                ),
              },
              ...(ep.requestExample ? { example: ep.requestExample } : {}),
            },
          },
        }
      : undefined;

  return {
    operationId: ep.id,
    tags: [ep.group],
    summary: `${ep.title}${ep.scope ? ` (scope: ${ep.scope})` : ""}`,
    description: ep.description,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(requestBody ? { requestBody } : {}),
    responses: {
      [String(ep.responseStatus)]: {
        description: ep.responseStatus === 201 ? "Created" : "OK",
        content: {
          "application/json": {
            example: ep.responseExample,
          },
        },
      },
      "400": { description: "Bad Request", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      "401": { description: "Unauthorized", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      "403": { description: "Forbidden (missing scope or blocked IP)", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      "404": { description: "Not Found", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
      "429": { description: "Rate Limit Exceeded (120 req/min)", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
    },
    ...(ep.scope ? { "x-required-scope": ep.scope } : {}),
    ...(ep.webhookEvents ? { "x-webhook-events": ep.webhookEvents } : {}),
  };
}

export function buildOpenApiSpec(baseUrl = "http://localhost:3000") {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const ep of API_DOCS_ENDPOINTS) {
    paths[ep.path] = paths[ep.path] || {};
    paths[ep.path][ep.method.toLowerCase()] = buildOperation(ep);
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "paypeople recruitment API",
      version: "1.0.0",
      description:
        "Standalone multi-tenant Recruitment Management REST API by hksworkspace. Authenticate with an API key (`Authorization: Bearer rk_live_...` or `X-API-Key: rk_live_...`). Rate limit: 120 requests/minute per API key.",
    },
    servers: [{ url: `${baseUrl}/api/v1`, description: "Version 1 API Server" }],
    components: {
      securitySchemes: {
        BearerApiKey: {
          type: "http",
          scheme: "bearer",
          description: "API key generated in Developer Portal (`rk_live_...`).",
        },
        HeaderApiKey: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
          description: "Alternative header authentication (`rk_live_...`).",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          properties: {
            ok: { type: "boolean", example: false },
            apiVersion: { type: "string", example: "v1" },
            error: {
              type: "object",
              properties: {
                code: { type: "integer", example: 403 },
                message: { type: "string", example: "Missing required API scope: candidates:read" },
              },
            },
          },
        },
        CandidateDTO: {
          type: "object",
          properties: {
            id: { type: "string" },
            candidateCode: { type: "string", example: "CND-0001" },
            name: { type: "string" },
            email: { type: "string" },
            phone: { type: "string" },
            location: { type: "string" },
            currentOrg: { type: "string" },
            currentDesignation: { type: "string" },
            totalExperience: { type: "string" },
            relevantExperience: { type: "string" },
            noticePeriod: { type: "string" },
            education: { type: "string" },
            university: { type: "string" },
            graduationYear: { type: "string" },
            skills: { type: "array", items: { type: "string" } },
            certifications: { type: "string" },
            source: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            hasResume: { type: "boolean" },
            resumeName: { type: "string" },
            notes: { type: "string" },
            appliedAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
      },
    },
    security: [{ BearerApiKey: [] }, { HeaderApiKey: [] }],
    paths,
    "x-scopes": API_SCOPES,
    "x-webhook-events": WEBHOOK_EVENTS,
    "x-webhook-headers": [
      "X-Paypeople-Event",
      "X-Paypeople-Event-Id",
      "X-Paypeople-Timestamp",
      "X-Paypeople-Signature (t=<unix>,v1=HMAC-SHA256(secret, '<timestamp>.<body>'))",
    ],
  };
}
