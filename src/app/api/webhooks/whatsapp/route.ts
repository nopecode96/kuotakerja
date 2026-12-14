import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env, EnvValidationError, getWaWebhookVerifyToken } from "@/lib/env";
import { verifyMetaWebhookSignature } from "@/lib/whatsapp";
import { processInboundWhatsAppMessage } from "@/lib/whatsapp-inbound";

const MetaWebhookSchema = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        id: z.string().optional(),
        changes: z
          .array(
            z.object({
              field: z.string().optional(),
              value: z
                .object({
                  messaging_product: z.string().optional(),
                  metadata: z
                    .object({
                      display_phone_number: z.string().optional(),
                      phone_number_id: z.string().optional(),
                    })
                    .optional(),
                  contacts: z
                    .array(
                      z.object({
                        wa_id: z.string().optional(),
                        profile: z
                          .object({
                            name: z.string().optional(),
                          })
                          .optional(),
                      })
                    )
                    .optional(),
                  messages: z
                    .array(
                      z.object({
                        id: z.string().optional(),
                        from: z.string(),
                        type: z.string(),
                        text: z.object({ body: z.string() }).optional(),
                        button: z.object({ text: z.string() }).optional(),
                        interactive: z
                          .object({
                            button_reply: z
                              .object({ title: z.string() })
                              .optional(),
                            list_reply: z
                              .object({ title: z.string() })
                              .optional(),
                          })
                          .optional(),
                      })
                    )
                    .optional(),
                })
                .optional(),
            })
          )
          .optional(),
      })
    )
    .optional(),
});

/**
 * Meta WhatsApp Cloud API webhook verification challenge handler.
 */
export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  try {
    const expectedToken = getWaWebhookVerifyToken();
    if (mode === "subscribe" && token === expectedToken && challenge) {
      return new NextResponse(challenge, {
        status: 200,
        headers: { "Content-Type": "text/plain" },
      });
    }
    return NextResponse.json(
      { error: "Webhook verification failed." },
      { status: 403 }
    );
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    throw error;
  }
}

/**
 * Multi-tenant inbound WhatsApp webhook routed by metadata.phone_number_id.
 */
export async function POST(request: NextRequest) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body." },
      { status: 400 }
    );
  }

  try {
    if (!env.MOCK_WHATSAPP) {
      const signature = request.headers.get("x-hub-signature-256");
      const valid = verifyMetaWebhookSignature(rawBody, signature);
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid webhook signature." },
          { status: 401 }
        );
      }
    }
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(
      { error: "Webhook signature verification error." },
      { status: 401 }
    );
  }

  let jsonPayload: unknown;
  try {
    jsonPayload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = MetaWebhookSchema.safeParse(jsonPayload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Malformed Meta webhook payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const results = [];

  for (const entry of parsed.data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      const messages = value?.messages ?? [];

      if (!phoneNumberId || messages.length === 0) {
        continue;
      }

      const contacts = value?.contacts ?? [];

      for (const msg of messages) {
        const messageText =
          msg.text?.body ??
          msg.button?.text ??
          msg.interactive?.button_reply?.title ??
          msg.interactive?.list_reply?.title ??
          "";

        if (!messageText.trim()) {
          continue;
        }

        const matchedContact = contacts.find((c) => c.wa_id === msg.from);
        const result = await processInboundWhatsAppMessage({
          phoneNumberId,
          waPhone: msg.from,
          waProfileName: matchedContact?.profile?.name ?? null,
          waMessageId: msg.id ?? null,
          messageBody: messageText,
          rawPayload: jsonPayload as Prisma.InputJsonValue,
          requestHeaders: request.headers,
        });

        results.push(result);
      }
    }
  }

  return NextResponse.json({ received: true, results }, { status: 200 });
}
