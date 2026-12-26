import { NextResponse } from "next/server";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const OPENAPI_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=60, s-maxage=60",
} as const;

export function apiV1Ok<T>(data: T, meta: Record<string, unknown> = {}) {
  return NextResponse.json(
    { ok: true, version: "v1", data, meta: { pii_excluded: true, ...meta } },
    { status: 200, headers: OPENAPI_CORS_HEADERS }
  );
}

export function apiV1Error(status: number, code: string, message: string) {
  return NextResponse.json(
    { ok: false, version: "v1", error: { code, message } },
    { status, headers: OPENAPI_CORS_HEADERS }
  );
}

export async function guardPublicApi(headers: Headers, scope: string, limit = 60) {
  const ip = clientIp(headers);
  const rl = await checkRateLimit(`openapi:${scope}:${ip}`, limit, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, version: "v1", error: { code: "RATE_LIMITED", message: "Too many requests." } },
      { status: 429, headers: { ...OPENAPI_CORS_HEADERS, "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  return null;
}

export function buildOpenApiSpec(siteUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "AgriCycle Open Ecosystem API",
      version: "1.0.0",
      description:
        "Public, read-only, non-PII agricultural byproduct marketplace, carbon estimate, and Digital Material Passport verification endpoints.",
    },
    servers: [{ url: `${siteUrl.replace(/\/$/, "")}/api/v1` }],
    paths: {
      "/categories": {
        get: {
          summary: "List active byproduct categories and reference CO2e factors",
          responses: { "200": { description: "Category list (reference factors only, unverified)." } },
        },
      },
      "/listings": {
        get: {
          summary: "List active marketplace listings (rounded area coords only, no private pickup addresses)",
          parameters: [
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
            { name: "region", in: "query", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Active public listings." } },
        },
      },
      "/impact": {
        get: {
          summary: "Get platform-level circular agriculture & estimated CO2e aggregate",
          responses: { "200": { description: "Aggregate platform impact metrics (unverified internal estimate)." } },
        },
      },
      "/passport/{batchCode}": {
        get: {
          summary: "Verify public Digital Material Passport & SHA-256 hash chain integrity",
          parameters: [{ name: "batchCode", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Public passport summary (no contact PII)." },
            "404": { description: "Batch code not found." },
          },
        },
      },
    },
  };
}
