"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

interface RefreshButtonProps {
  label?: string;
  variant?: "header" | "solid";
}

export function RefreshButton({
  label = "Refresh",
  variant = "header",
}: RefreshButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    startTransition(() => {
      router.refresh();
    });
  }

  const classes =
    variant === "solid"
      ? "pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
      : "pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-emerald-900/50 px-3 text-sm font-medium text-emerald-100 hover:bg-emerald-800/70 disabled:opacity-60";

  return (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isPending}
      title="Refresh ledger from database"
      className={classes}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`}
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
      <span className={variant === "header" ? "hidden sm:inline" : ""}>
        {isPending ? "Refreshing..." : label}
      </span>
    </button>
  );
}
