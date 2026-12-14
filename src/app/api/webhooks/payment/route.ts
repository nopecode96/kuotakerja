import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { processCreditOrderPayment } from "@/lib/credits";
import { env, getPaymentWebhookSecret } from "@/lib/env";

const PaymentWebhookSchema = z.object({
  externalRef: z.string().min(3),
  status: z.enum(["PAID", "FAILED", "EXPIRED"]),
  gatewayRef: z.string().optional(),
  channel: z.string().optional(),
});

function verifySignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const normalized = signatureHeader.replace(/^sha256=/, "");
  const a = Buffer.from(normalized);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const webhookSecret = getPaymentWebhookSecret();
  const signature = request.headers.get("x-payment-signature");
  const authBearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  let authorized = false;

  if (webhookSecret) {
    if (
      (signature && verifySignature(rawBody, signature, webhookSecret)) ||
      (authBearer && authBearer === webhookSecret)
    ) {
      authorized = true;
    }
  }

  // Allow authenticated tenant dev simulation when MOCK_WHATSAPP=true
  if (!authorized && env.MOCK_WHATSAPP) {
    const tenant = await getAuthenticatedTenant();
    if (tenant) authorized = true;
  }

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = PaymentWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload webhook pembayaran tidak valid." },
      { status: 400 }
    );
  }

  const result = await processCreditOrderPayment({
    externalRef: parsed.data.externalRef,
    status: parsed.data.status,
    gatewayMetadata: {
      ...(parsed.data.gatewayRef ? { gatewayRef: parsed.data.gatewayRef } : {}),
      ...(parsed.data.channel ? { channel: parsed.data.channel } : {}),
    },
  });

  if (!result) {
    return NextResponse.json(
      { error: "Order transaksi tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    order: result.order,
    alreadyProcessed: result.alreadyProcessed,
    balanceAfter: result.balanceAfter,
  });
}
