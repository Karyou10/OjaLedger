import { NextResponse } from "next/server";
import { handleIncomingAudioMessage } from "@/lib/chat-handler";
import { MAX_AUDIO_BYTES, normalizeAudioMimeType } from "@/lib/parser";

export const dynamic = "force-dynamic";

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".webm": "audio/webm",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
};

function inferAudioMimeType(file: File): string {
  const normalized = normalizeAudioMimeType(file.type || "");
  if (normalized.startsWith("audio/")) return normalized;

  const name = file.name.toLowerCase();
  for (const [ext, mime] of Object.entries(EXTENSION_MIME_MAP)) {
    if (name.endsWith(ext)) return mime;
  }
  return normalized;
}

/**
 * Accepts a voice note from Web Chat (recorded via mic or uploaded file) and runs
 * the exact same handleIncomingAudioMessage() backend as Twilio WhatsApp voice notes.
 */
export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data with an 'audio' file." },
      { status: 400 }
    );
  }

  const audioField = formData.get("audio");
  const senderField = formData.get("senderId");
  const senderId =
    typeof senderField === "string" && senderField.trim().length > 0
      ? senderField.trim().slice(0, 100)
      : "web-trader";

  if (!(audioField instanceof File)) {
    return NextResponse.json(
      { error: "Missing 'audio' file in upload." },
      { status: 400 }
    );
  }

  if (audioField.size === 0) {
    return NextResponse.json(
      { error: "Uploaded audio file is empty." },
      { status: 400 }
    );
  }

  if (audioField.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      { error: "Audio file is too large (max 10 MB)." },
      { status: 400 }
    );
  }

  const mimeType = inferAudioMimeType(audioField);
  if (!mimeType.startsWith("audio/")) {
    return NextResponse.json(
      { error: `Unsupported file type (${audioField.type || "unknown"}). Please upload an audio file.` },
      { status: 400 }
    );
  }

  try {
    const buffer = Buffer.from(await audioField.arrayBuffer());
    const result = await handleIncomingAudioMessage({
      senderId,
      audioBuffer: buffer,
      mimeType,
    });
    return NextResponse.json(result);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown audio error";
    console.error("[api/chat/audio] Error handling voice note:", detail);
    return NextResponse.json(
      {
        error: "Could not transcribe or parse that voice note right now. Please try again.",
        detail,
      },
      { status: 502 }
    );
  }
}
