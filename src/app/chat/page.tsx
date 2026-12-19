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

function MicIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
      <path d="M12 19v3" />
      <path d="M8 22h8" />
    </svg>
  );
}

function UploadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8 12 3 7 8" />
      <path d="M12 3v12" />
    </svg>
  );
}

function SendIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4z" />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CloseIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function LedgerIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z" />
      <path d="M8 7h7" />
      <path d="M8 11h7" />
      <path d="M8 15h4" />
    </svg>
  );
}

function formatRecordingTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function WebChatPage() {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  async function sendMessage(text: string, isQuickAction = false) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userBubble: ChatBubble = {
      id: `user-${Date.now()}`,
      role: "trader",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userBubble]);
    if (!isQuickAction) {
      setInput("");
    }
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
        // Retain draft on failure so the trader never has to retype a failed entry
        if (!isQuickAction) {
          setInput(trimmed);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "error",
            text: data.detail || data.error || "Something went wrong. Your message is still in the box to retry.",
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
      if (!isQuickAction) {
        setInput(trimmed);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "error",
          text: "Network error reaching /api/chat. Check your connection and try sending again.",
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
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
    <div className="min-h-dvh bg-[#F6F4EF] sm:px-4 sm:py-4">
      <div className="mx-auto flex h-dvh max-w-2xl flex-col overflow-hidden bg-[#F6F4EF] sm:h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border sm:border-[#E7E3DA]">
        {/* Header — consistent visual vocabulary with Dashboard */}
        <header className="safe-top flex shrink-0 items-center justify-between gap-3 border-b border-emerald-950/20 bg-[#064E3B] px-4 pb-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-800/80 text-emerald-100 ring-1 ring-white/10">
              <LedgerIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight text-white">
                OjaLedger Chat
              </h1>
              <p className="truncate text-xs text-emerald-200">
                Text &amp; voice · Same backend as WhatsApp
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="pressable inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-emerald-900/50 px-3 text-xs font-semibold text-white hover:bg-emerald-800/70"
          >
            <LedgerIcon className="h-3.5 w-3.5 text-emerald-200" />
            <span>Dashboard</span>
          </Link>
        </header>

        {/* Scrollable message feed */}
        <main
          aria-live="polite"
          className="chat-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {messages.map((msg) => {
            const isTrader = msg.role === "trader";
            const isError = msg.role === "error";
            const isPending =
              msg.status === "awaiting_confirmation" ||
              msg.status === "awaiting_customer_choice";
            const isSaved = msg.status === "saved";

            return (
              <div
                key={msg.id}
                className={`msg-enter flex ${isTrader ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-4 py-3 text-sm leading-relaxed tabular-nums ${
                    isTrader
                      ? "rounded-br-sm bg-[#065F46] text-white"
                      : isError
                        ? "rounded-bl-sm border border-red-200 bg-red-50 text-red-900"
                        : isPending
                          ? "rounded-bl-sm border border-amber-300/80 bg-amber-50/85 text-stone-900"
                          : isSaved
                            ? "rounded-bl-sm border border-emerald-200 bg-emerald-50/75 text-stone-900"
                            : "rounded-bl-sm border border-[#E7E3DA] bg-white text-stone-900"
                  }`}
                >
                  {isPending && (
                    <p className="mb-1 text-[11px] font-semibold text-amber-800">
                      Review before saving
                    </p>
                  )}
                  {isSaved && (
                    <p className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                      <CheckIcon className="h-3.5 w-3.5" />
                      <span>Saved to ledger</span>
                    </p>
                  )}
                  <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="msg-enter flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#E7E3DA] bg-white px-4 py-2.5 text-sm text-stone-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-700" />
                <span>Thinking...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </main>

        {/* Tactile confirmation strip */}
        {awaitingConfirmation && !loading && (
          <div className="msg-enter flex shrink-0 gap-2.5 border-t border-amber-200 bg-amber-50/90 px-4 py-2.5">
            <button
              type="button"
              onClick={() => void sendMessage("YES", true)}
              className="pressable inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900"
            >
              <CheckIcon className="h-4 w-4" />
              <span>YES, Save</span>
            </button>
            <button
              type="button"
              onClick={() => void sendMessage("NO", true)}
              className="pressable inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-100"
            >
              <CloseIcon className="h-4 w-4" />
              <span>NO, Cancel</span>
            </button>
          </div>
        )}

        {/* Bottom composer with voice controls & safe-area inset */}
        <div className="safe-bottom shrink-0 border-t border-[#E7E3DA] bg-white px-3 pt-2.5">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleRecording()}
              disabled={loading}
              className={`pressable inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                recording
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "border border-[#DDD8CD] bg-[#FAF8F4] text-stone-800 hover:bg-stone-100"
              }`}
            >
              <MicIcon className="h-3.5 w-3.5" />
              <span>{recording ? "Stop & Send Voice" : "Record Voice Note"}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || recording}
              className="pressable inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DDD8CD] bg-[#FAF8F4] px-3 text-xs font-semibold text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UploadIcon className="h-3.5 w-3.5" />
              <span>Upload Audio</span>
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
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 tabular-nums">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                Recording {formatRecordingTimer(recordingSeconds)}
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              enterKeyHint="send"
              placeholder="Type a sale, payment, restock, or question..."
              disabled={loading || recording}
              className="min-h-[44px] flex-1 rounded-xl border border-[#D8D3C8] bg-[#FDFCFA] px-3.5 py-2 text-base text-stone-900 placeholder:text-stone-500 transition-colors duration-150 focus:border-emerald-700 focus:bg-white sm:text-sm"
            />
            <button
              type="submit"
              disabled={loading || recording || !input.trim()}
              aria-label="Send message"
              className="pressable inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Send</span>
              <SendIcon className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
