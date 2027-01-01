import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { resolveRoute } from "@/modules/logistics/routing";

const coordSchema = z.object({
  lat: z.number().finite(),
  lng: z.number().finite(),
  precision: z.enum(["exact_verified", "area_rounded", "estimated", "unknown"]).optional(),
});

const requestSchema = z.object({
  origin: coordSchema,
  destination: coordSchema,
});

export async function POST(req: Request) {
  const rl = await checkRateLimit(`logistics-route:${clientIp(req.headers)}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "RATE_LIMITED" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "INVALID_COORDS" }, { status: 400 });
  }

  const result = await resolveRoute({
    origin: parsed.data.origin,
    destination: parsed.data.destination,
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json(result, {
    status: 200,
    headers: { "X-Content-Type-Options": "nosniff" },
  });
}
