import { NextResponse } from "next/server";
import { handleIncomingMessage } from "@/lib/chat-handler";

interface ChatRequestBody {
  message?: unknown;
  senderId?: unknown;
}

export async function POST(request: Request) {
  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body. Expected { message, senderId }." },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const senderId =
    typeof body.senderId === "string" && body.senderId.trim().length > 0
      ? body.senderId.trim().slice(0, 100)
      : "web-trader";

  if (!message) {
    return NextResponse.json(
      { error: "Message cannot be empty." },
      { status: 400 }
    );
  }

  if (message.length > 1000) {
    return NextResponse.json(
      { error: "Message is too long (max 1,000 characters)." },
      { status: 400 }
    );
  }

  try {
    const result = await handleIncomingMessage({ senderId, text: message });
    return NextResponse.json(result);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown server error";
    console.error("[api/chat] Error handling message:", detail);
    return NextResponse.json(
      {
        error:
          "Could not process your message right now. Please try again in a moment.",
        detail,
      },
      { status: 502 }
    );
  }
}
