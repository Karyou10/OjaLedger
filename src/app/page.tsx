import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">OjaLedger</h1>
      <p className="mt-3 text-stone-600">
        WhatsApp AI bookkeeper for market traders in Ilorin, Nigeria.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/chat"
          className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Open Web Chat
        </Link>
        <a
          href="/api/health"
          className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Check Database Health
        </a>
      </div>
    </main>
  );
}
