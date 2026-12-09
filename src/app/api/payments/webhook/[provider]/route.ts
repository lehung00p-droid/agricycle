import { NextResponse, type NextRequest } from "next/server";
import { processPaymentWebhook } from "@/lib/payments/process";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: { provider: string } }) {
  const raw = await request.text();
  if (raw.length > 100_000) return NextResponse.json({ ok: false }, { status: 413 });
  const res = await processPaymentWebhook(params.provider, raw, request.headers);
  return NextResponse.json(res.body, { status: res.status });
}
