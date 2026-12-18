export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">OjaLedger</h1>
      <p className="mt-3 text-stone-600">
        Phase 0 setup is ready. Use{" "}
        <code className="rounded bg-stone-200 px-1.5 py-0.5 text-sm">
          /api/health
        </code>{" "}
        to verify the Supabase connection.
      </p>
    </main>
  );
}
