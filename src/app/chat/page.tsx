"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

interface ChatBubble {
  id: string;
  role: "trader" | "assistant" | "error";
  text: string;
  status?: string;
}

const WELCOME_MESSAGE: ChatBubble = {
  id: "welcome",
  role: "assistant",
  text: 'Welcome to OjaLedger! Send a sale, payment, or restock in English, Yoruba, or Pidgin.\nExample: "Mama Tunde took 2 bags of rice, paid 40k, owes 25k."',
};

export default function WebChatPage() {
  const [messages, setMessages] = useState<ChatBubble[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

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
            Web fallback (same backend as WhatsApp)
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

      <form
        onSubmit={handleSubmit}
        className="flex gap-2 border-t border-stone-200 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a sale, payment, restock, or question..."
          disabled={loading}
          className="flex-1 rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
