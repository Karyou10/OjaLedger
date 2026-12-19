import { NextResponse } from "next/server";
import {
  downloadTwilioMedia,
  twilioWhatsAppAdapter,
} from "@/lib/channels/twilio";
import {
  handleIncomingAudioMessage,
  handleIncomingMessage,
} from "@/lib/chat-handler";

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

async function deliverReply(
  incoming: { senderId: string; recipientId: string | null; accountSid: string | null },
  replyText: string
): Promise<Response> {
  // Real Twilio One Console webhooks include AccountSid; send the reply explicitly
  // via Twilio's Messages REST API (which One Console trial numbers deliver reliably)
  // and acknowledge the webhook with empty TwiML so no duplicate reply is sent.
  if (incoming.accountSid) {
    try {
      await twilioWhatsAppAdapter.sendReply(incoming.senderId, replyText, {
        from: incoming.recipientId,
        accountSid: incoming.accountSid,
      });
      console.info("[webhook/twilio] Sent reply via Twilio REST API");
      return twilioWhatsAppAdapter.buildEmptyReplyResponse();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Unknown REST error";
      console.error("[webhook/twilio] REST send failed; falling back to TwiML:", detail);
      return twilioWhatsAppAdapter.buildReplyResponse(replyText);
    }
  }

  // Local test requests without AccountSid return inline TwiML directly without
  // spending Twilio trial message allowance.
  return twilioWhatsAppAdapter.buildReplyResponse(replyText);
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

  // Handle sandbox join handshakes cleanly if Twilio forwards them to the custom webhook.
  if (/^join\s+/i.test(incoming.text)) {
    return deliverReply(
      incoming,
      'OjaLedger is connected! Send a sale, payment, restock, or question (for example: "Who owes me?").'
    );
  }

  // Phase 6: Download WhatsApp voice note from MediaUrl0 (Basic Auth) and run
  // the single-call Gemini transcription + parsing pipeline.
  if (
    incoming.numMedia > 0 &&
    incoming.mediaContentType?.toLowerCase().startsWith("audio/")
  ) {
    if (!incoming.mediaUrl) {
      return deliverReply(
        incoming,
        "I received an audio message without a media link. Please resend your voice note."
      );
    }

    try {
      const media = await downloadTwilioMedia(incoming.mediaUrl, {
        accountSid: incoming.accountSid,
        fallbackContentType: incoming.mediaContentType,
      });
      const result = await handleIncomingAudioMessage({
        senderId: incoming.senderId,
        audioBuffer: media.buffer,
        mimeType: media.mimeType,
      });
      return deliverReply(incoming, result.reply);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Unknown audio error";
      console.error("[webhook/twilio] Voice note error:", detail);
      return deliverReply(
        incoming,
        "Sorry, I could not process that voice note. Please try speaking clearly again or send text."
      );
    }
  }

  if (!incoming.text) {
    return deliverReply(
      incoming,
      'Please send a text message with a sale, payment, restock, or question (for example: "Who owes me?").'
    );
  }

  if (incoming.text.length > 1000) {
    return deliverReply(
      incoming,
      "Your message is too long (max 1,000 characters). Please shorten it and try again."
    );
  }

  try {
    const result = await handleIncomingMessage({
      senderId: incoming.senderId,
      text: incoming.text,
    });
    return deliverReply(incoming, result.reply);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown error";
    console.error("[webhook/twilio] Error handling WhatsApp message:", detail);
    return deliverReply(
      incoming,
      "Sorry, OjaLedger could not process your message right now. Please try again in a moment."
    );
  }
}
