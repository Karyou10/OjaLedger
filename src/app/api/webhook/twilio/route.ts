import { NextResponse } from "next/server";
import { twilioWhatsAppAdapter } from "@/lib/channels/twilio";
import { handleIncomingMessage } from "@/lib/chat-handler";

export const dynamic = "force-dynamic";

/**
 * Simple GET health response so you can confirm the deployed webhook URL is reachable.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    channel: twilioWhatsAppAdapter.name,
    status: "ready",
  });
}

/**
 * Receives incoming WhatsApp messages from the Twilio Sandbox and delegates
 * directly to the shared handleIncomingMessage() backend used by Web Chat.
 */
export async function POST(request: Request) {
  let incoming;
  try {
    incoming = await twilioWhatsAppAdapter.parseIncoming(request);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Malformed body";
    console.error("[webhook/twilio] Failed parsing request body:", detail);
    return new Response("Bad Request", { status: 400 });
  }

  if (!twilioWhatsAppAdapter.verifySignature(request, incoming.rawParams)) {
    return new Response("Forbidden: invalid Twilio signature", { status: 403 });
  }

  if (!incoming.senderId) {
    return new Response("Bad Request: missing From field", { status: 400 });
  }

  // Phase 6 will replace this audio branch with Gemini voice-note transcription + parsing.
  if (
    incoming.numMedia > 0 &&
    incoming.mediaContentType?.toLowerCase().startsWith("audio/")
  ) {
    return twilioWhatsAppAdapter.buildReplyResponse(
      "Voice note received! Voice note transcription will be enabled in Phase 6. Please send a text message for now."
    );
  }

  if (!incoming.text) {
    return twilioWhatsAppAdapter.buildReplyResponse(
      'Please send a text message with a sale, payment, restock, or question (for example: "Who owes me?").'
    );
  }

  if (incoming.text.length > 1000) {
    return twilioWhatsAppAdapter.buildReplyResponse(
      "Your message is too long (max 1,000 characters). Please shorten it and try again."
    );
  }

  try {
    const result = await handleIncomingMessage({
      senderId: incoming.senderId,
      text: incoming.text,
    });
    return twilioWhatsAppAdapter.buildReplyResponse(result.reply);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown error";
    console.error("[webhook/twilio] Error handling WhatsApp message:", detail);
    return twilioWhatsAppAdapter.buildReplyResponse(
      "Sorry, OjaLedger could not process your message right now. Please try again in a moment."
    );
  }
}
