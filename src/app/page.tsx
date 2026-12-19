import Link from "next/link";
import { RefreshButton } from "@/components/RefreshButton";
import { getDashboardData, type DashboardData } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
}

function formatDaysAgo(days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function pluralizeUnit(quantity: number, unit: string): string {
  return quantity === 1 ? unit : `${unit}s`;
}

function formatLagosDate(iso: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function formatLagosTime(iso: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function LedgerIcon({ className = "h-5 w-5" }: { className?: string }) {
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

function ChatBubbleIcon({ className = "h-4 w-4" }: { className?: string }) {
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
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
    </svg>
  );
}

function SendReminderIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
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

function AlertTriangleIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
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
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export default async function DashboardPage() {
  let data: DashboardData | null = null;
  let errorMessage: string | null = null;

  try {
    data = await getDashboardData();
  } catch (err) {
    errorMessage =
      err instanceof Error ? err.message : "Could not load ledger data.";
  }

  return (
    <div className="min-h-dvh bg-[#F6F4EF] text-stone-900">
      <header className="safe-top border-b border-emerald-950/20 bg-[#064E3B] pb-3.5 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-800/80 text-emerald-100 ring-1 ring-white/10">
              <LedgerIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-white">
                OjaLedger
              </h1>
              <p className="truncate text-xs text-emerald-200">
                Ilorin Market Bookkeeper
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <RefreshButton />

            <Link
              href="/chat"
              className="pressable inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-50 sm:px-3.5"
            >
              <ChatBubbleIcon className="h-4 w-4 text-emerald-800" />
              <span className="sm:hidden">Chat</span>
              <span className="hidden sm:inline">Open Web Chat</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {errorMessage || !data ? (
          <section
            role="alert"
            className="rounded-xl border border-red-200 bg-white p-6"
          >
            <h2 className="text-base font-semibold text-red-900">
              Unable to load live ledger
            </h2>
            <p className="mt-1.5 max-w-[65ch] text-sm text-stone-700">
              {errorMessage}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <RefreshButton label="Try again" variant="solid" />
              <a
                href="/api/health"
                className="pressable inline-flex min-h-[40px] items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Check database health
              </a>
            </div>
          </section>
        ) : (
          <>
            {/* Today's Ledger Summary Strip — single elevation (border only), clear hierarchy */}
            <section aria-labelledby="today-ledger-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="today-ledger-heading"
                  className="text-lg font-semibold tracking-tight text-stone-950"
                >
                  Today&apos;s Ledger
                </h2>
                <p className="text-xs text-stone-600 tabular-nums">
                  {formatLagosDate(data.generatedAt)} · Updated{" "}
                  {formatLagosTime(data.generatedAt)} WAT
                </p>
              </div>

              <div className="mt-3 overflow-hidden rounded-xl border border-[#E7E3DA] bg-white">
                <div className="grid grid-cols-1 divide-y divide-[#E7E3DA] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
                  {/* Primary metric: Today's Sales */}
                  <div className="bg-[#FDFCFA] p-5 sm:border-r sm:border-b sm:border-[#E7E3DA] lg:border-b-0">
                    <p className="text-xs font-medium text-stone-600">
                      Today&apos;s Sales
                    </p>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight text-stone-950 tabular-nums">
                      {formatNaira(data.todaySales.totalSales)}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-600 tabular-nums">
                      {data.todaySales.salesCount}{" "}
                      {data.todaySales.salesCount === 1 ? "sale" : "sales"}{" "}
                      recorded today
                    </p>
                  </div>

                  {/* Collected Today */}
                  <div className="p-5 sm:border-b sm:border-[#E7E3DA] lg:border-r lg:border-b-0">
                    <p className="text-xs font-medium text-stone-600">
                      Collected Today
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-800 tabular-nums">
                      {formatNaira(data.todaySales.totalCollected)}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-600">
                      Cash &amp; debt payments today
                    </p>
                  </div>

                  {/* Total Owed */}
                  <div className="p-5 sm:border-r sm:border-[#E7E3DA]">
                    <p className="text-xs font-medium text-stone-600">
                      Total Owed
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight text-amber-800 tabular-nums">
                      {formatNaira(data.todaySales.totalOutstandingDebt)}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-600 tabular-nums">
                      Across {data.todaySales.debtorCount}{" "}
                      {data.todaySales.debtorCount === 1 ? "debtor" : "debtors"}
                    </p>
                  </div>

                  {/* Low Stock Alerts */}
                  <div className="p-5">
                    <p className="text-xs font-medium text-stone-600">
                      Low Stock Alerts
                    </p>
                    <p
                      className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${
                        data.todaySales.lowStockCount > 0
                          ? "text-red-700"
                          : "text-emerald-800"
                      }`}
                    >
                      {data.todaySales.lowStockCount}
                    </p>
                    <p className="mt-1.5 text-xs text-stone-600">
                      {data.todaySales.lowStockCount === 0
                        ? "All items above threshold"
                        : data.todaySales.lowStockCount === 1
                          ? "Item at or below minimum"
                          : "Items at or below minimum"}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Primary workspace panels: Debtors + Stock Levels */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Debtors List (7 cols on desktop — primary action surface) */}
              <section
                aria-labelledby="debtors-heading"
                className="overflow-hidden rounded-xl border border-[#E7E3DA] bg-white lg:col-span-7"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E3DA] bg-[#FAF8F4] px-5 py-3.5">
                  <h2
                    id="debtors-heading"
                    className="text-base font-semibold text-stone-950"
                  >
                    Debtors ({data.debtors.length})
                  </h2>
                  <p className="text-xs text-stone-600">
                    Computed live: sales minus payments
                  </p>
                </div>

                {data.debtors.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <p className="text-sm font-medium text-stone-800">
                      All settled — no customers owe you right now.
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      Record a credit sale in Web Chat to start tracking balances.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#EFECE4]">
                    {data.debtors.map((debtor) => (
                      <li
                        key={debtor.id}
                        className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors duration-150 hover:bg-[#FAF8F4] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                      >
                        <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 sm:block">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-stone-950">
                              {debtor.name}
                            </p>
                            <p className="mt-0.5 text-xs text-stone-600 tabular-nums">
                              Last entry: {formatDaysAgo(debtor.daysSinceLastEntry)}
                            </p>
                          </div>

                          <span className="shrink-0 text-base font-bold text-amber-900 tabular-nums sm:hidden">
                            {formatNaira(debtor.amountOwed)}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="hidden text-base font-bold text-amber-900 tabular-nums sm:inline">
                            {formatNaira(debtor.amountOwed)}
                          </span>

                          {debtor.reminderUrl ? (
                            <a
                              href={debtor.reminderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Send WhatsApp payment reminder to ${debtor.name}`}
                              className="pressable inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white hover:bg-emerald-900 sm:min-h-[38px] sm:w-auto"
                            >
                              <SendReminderIcon className="h-3.5 w-3.5" />
                              <span>Remind on WhatsApp</span>
                            </a>
                          ) : (
                            <span className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-stone-200 bg-stone-50 px-3 text-xs font-medium text-stone-500 sm:min-h-[38px] sm:w-auto">
                              No phone
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Stock Levels (5 cols on desktop) */}
              <section
                aria-labelledby="stock-heading"
                className="overflow-hidden rounded-xl border border-[#E7E3DA] bg-white lg:col-span-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E7E3DA] bg-[#FAF8F4] px-5 py-3.5">
                  <h2
                    id="stock-heading"
                    className="text-base font-semibold text-stone-950"
                  >
                    Stock Levels ({data.stock.length})
                  </h2>
                  <p className="text-xs text-stone-600">Low stock first</p>
                </div>

                {data.stock.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <p className="text-sm font-medium text-stone-800">
                      No products in inventory yet.
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      Run the seed script or record a restock in Web Chat.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#EFECE4]">
                    {data.stock.map((item) => (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors duration-150 ${
                          item.isLowStock
                            ? "bg-red-50/45 hover:bg-red-50/75"
                            : "hover:bg-[#FAF8F4]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-stone-950">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-stone-600 tabular-nums">
                            Min alert: {item.lowStockThreshold}{" "}
                            {pluralizeUnit(item.lowStockThreshold, item.unit)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="text-sm font-semibold text-stone-900 tabular-nums">
                            {item.stockQuantity}{" "}
                            {pluralizeUnit(item.stockQuantity, item.unit)}
                          </span>

                          {item.isLowStock ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                              <AlertTriangleIcon className="h-3 w-3" />
                              <span>LOW STOCK</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              OK
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
