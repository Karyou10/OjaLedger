import Link from "next/link";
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
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-emerald-800 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-bold tracking-tight">OjaLedger</h1>
            <p className="text-xs text-emerald-100">
              Ilorin Market AI Bookkeeper Dashboard
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/chat"
              className="rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
            >
              Open Web Chat
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">
        {errorMessage || !data ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <p className="font-semibold">Unable to load dashboard</p>
            <p className="mt-1">{errorMessage}</p>
          </div>
        ) : (
          <>
            {/* Today's Sales Summary */}
            <section aria-labelledby="today-summary-heading">
              <h2
                id="today-summary-heading"
                className="text-sm font-semibold uppercase tracking-wide text-stone-500"
              >
                Today&apos;s Sales Summary
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
                  <p className="text-xs font-medium text-stone-500">
                    Today&apos;s Sales
                  </p>
                  <p className="mt-1 text-2xl font-bold text-stone-900">
                    {formatNaira(data.todaySales.totalSales)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {data.todaySales.salesCount}{" "}
                    {data.todaySales.salesCount === 1 ? "sale" : "sales"} recorded
                    today
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
                  <p className="text-xs font-medium text-stone-500">
                    Collected Today
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {formatNaira(data.todaySales.totalCollected)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Cash &amp; debt payments today
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
                  <p className="text-xs font-medium text-stone-500">
                    Total Owed
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-700">
                    {formatNaira(data.todaySales.totalOutstandingDebt)}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    Across {data.todaySales.debtorCount}{" "}
                    {data.todaySales.debtorCount === 1 ? "debtor" : "debtors"}
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
                  <p className="text-xs font-medium text-stone-500">
                    Low Stock Alerts
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold ${
                      data.todaySales.lowStockCount > 0
                        ? "text-red-600"
                        : "text-emerald-700"
                    }`}
                  >
                    {data.todaySales.lowStockCount}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {data.todaySales.lowStockCount === 1
                      ? "item needs restocking"
                      : "items need restocking"}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Debtors List */}
              <section
                aria-labelledby="debtors-heading"
                className="rounded-xl border border-stone-200 bg-white shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
                  <h2
                    id="debtors-heading"
                    className="text-base font-semibold text-stone-900"
                  >
                    Debtors ({data.debtors.length})
                  </h2>
                  <span className="text-xs text-stone-500">
                    Calculated from ledger
                  </span>
                </div>

                {data.debtors.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-stone-500">
                    No customers currently owe money.
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {data.debtors.map((debtor) => (
                      <li
                        key={debtor.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                      >
                        <div>
                          <p className="font-semibold text-stone-900">
                            {debtor.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            Last entry: {formatDaysAgo(debtor.daysSinceLastEntry)}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-base font-bold text-amber-800">
                            {formatNaira(debtor.amountOwed)}
                          </span>
                          {debtor.reminderUrl ? (
                            <a
                              href={debtor.reminderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              Remind on WhatsApp
                            </a>
                          ) : (
                            <span className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-500">
                              No phone
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Stock List */}
              <section
                aria-labelledby="stock-heading"
                className="rounded-xl border border-stone-200 bg-white shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
                  <h2
                    id="stock-heading"
                    className="text-base font-semibold text-stone-900"
                  >
                    Stock Levels ({data.stock.length})
                  </h2>
                  <span className="text-xs text-stone-500">
                    Low-stock items listed first
                  </span>
                </div>

                {data.stock.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-stone-500">
                    No products found. Run the seed script to populate items.
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {data.stock.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-5 py-4"
                      >
                        <div>
                          <p className="font-semibold text-stone-900">
                            {item.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            Low-stock alert at {item.lowStockThreshold}{" "}
                            {pluralizeUnit(item.lowStockThreshold, item.unit)}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-stone-800">
                            {item.stockQuantity}{" "}
                            {pluralizeUnit(item.stockQuantity, item.unit)}
                          </span>
                          {item.isLowStock ? (
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                              LOW STOCK
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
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
