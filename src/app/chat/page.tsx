"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";

interface ChatBubble {
  id: string;
  role: "trader" | "assistant" | "error";
  text: string;
  status?: string;
}

const WELCOME_MESSAGE: ChatBubble = {
  id: "welcome",
  role: "assistant",
  text: 'Welcome to OjaLedger! Send a text or voice note in English, Yoruba, or Pidgin.\nExample: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k."',
};

export default function WebChatPage() {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userBubble: ChatBubble = {
      id: `user-${Date.now()}`,
      role: "trader",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userBubble]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderId: "web-trader",
          message: trimmed,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "error",
            text: data.detail || data.error || "Something went wrong.",
          },
        ]);
        return;
      }

      setAwaitingConfirmation(data.status === "awaiting_confirmation");
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          status: data.status,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: "Network error reaching /api/chat. Check that the server is running.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function sendAudioBlob(blob: Blob, label: string, filename: string) {
    if (loading) return;

    setMessages((prev) => [
      ...prev,
      {
        id: `voice-${Date.now()}`,
        role: "trader",
        text: label,
      },
    ]);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("senderId", "web-trader");
      formData.append("audio", blob, filename);

      const response = await fetch("/api/chat/audio", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "error",
            text: data.detail || data.error || "Could not process voice note.",
          },
        ]);
        return;
      }

      setAwaitingConfirmation(data.status === "awaiting_confirmation");
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          status: data.status,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: "Network error uploading voice note to /api/chat/audio.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function toggleRecording() {
    if (loading) return;

    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: "Microphone recording is not supported in this browser. Use Upload Audio instead.",
        },
      ]);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
          ? "audio/ogg;codecs=opus"
          : "";

      const recorder = preferredType
        ? new MediaRecorder(stream, { mimeType: preferredType })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = recorder.mimeType || "audio/webm";
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        if (blob.size > 0) {
          void sendAudioBlob(blob, "[Voice note recorded]", `voice-note.${ext}`);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: "Microphone permission was denied or no microphone was found. Use Upload Audio instead.",
        },
      ]);
    }
  }

  function handleAudioUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void sendAudioBlob(file, `[Voice note: ${file.name}]`, file.name);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="mx-auto flex h-screen max-w-2xl flex-col bg-stone-100">
      <header className="flex items-center justify-between border-b border-stone-200 bg-emerald-800 px-4 py-3 text-white">
        <div>
          <h1 className="text-lg font-semibold leading-tight">OjaLedger Chat</h1>
          <p className="text-xs text-emerald-100">
            Web fallback (text &amp; voice — same backend as WhatsApp)
          </p>
        </div>
        <Link
          href="/"
          className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
        >
          Dashboard
        </Link>
      </header>

      <main className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((msg) => {
          const isTrader = msg.role === "trader";
          const isError = msg.role === "error";
          return (
            <div
              key={msg.id}
              className={`flex ${isTrader ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  isTrader
                    ? "rounded-br-sm bg-emerald-700 text-white"
                    : isError
                      ? "rounded-bl-sm border border-red-200 bg-red-50 text-red-800"
                      : "rounded-bl-sm border border-stone-200 bg-white text-stone-900"
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm border border-stone-200 bg-white px-4 py-2.5 text-sm text-stone-500">
              Thinking...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      {awaitingConfirmation && !loading && (
        <div className="flex gap-2 border-t border-stone-200 bg-amber-50 px-4 py-2">
          <button
            type="button"
            onClick={() => void sendMessage("YES")}
            className="flex-1 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            YES, Save
          </button>
          <button
            type="button"
            onClick={() => void sendMessage("NO")}
            className="flex-1 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
          >
            NO, Cancel
          </button>
        </div>
      )}

      <div className="border-t border-stone-200 bg-white p-3">
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleRecording()}
            disabled={loading}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              recording
                ? "bg-red-600 text-white hover:bg-red-700"
                : "border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
            }`}
          >
            {recording ? "Stop & Send Voice" : "Record Voice Note"}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || recording}
            className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            Upload Audio
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.ogg,.mp3,.wav,.m4a,.webm"
            onChange={handleAudioUpload}
            className="hidden"
            aria-label="Upload audio voice note"
          />

          {recording && (
            <span className="text-xs font-medium text-red-600">
              Recording... speak clearly
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a sale, payment, restock, or question..."
            disabled={loading || recording}
            className="flex-1 rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || recording || !input.trim()}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
