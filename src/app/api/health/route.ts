import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";

/**
 * Health check endpoint that confirms the app can reach the configured Supabase project.
 * Works before any Phase 1 database tables exist by probing the PostgREST root endpoint.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const key = serviceKey || anonKey;

  if (!url || !key) {
    return NextResponse.json(
      {
        ok: false,
        database: "not_configured",
        error:
          "Missing Supabase environment variables. Copy .env.example to .env.local and add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 }
    );
  }

  try {
    // Instantiate the Supabase SDK client to confirm configuration parses cleanly.
    getSupabaseClient();

    const endpoint = `${url.replace(/\/$/, "")}/rest/v1/`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      console.error(
        `[health] Supabase connection check failed with HTTP ${response.status}`
      );
      return NextResponse.json(
        {
          ok: false,
          database: "unreachable",
          error: `Supabase returned HTTP ${response.status}. Check your URL and API key in .env.local.`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      database: "connected",
      keyType: serviceKey ? "service_role" : "anon",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[health] Supabase connection error:", message);
    return NextResponse.json(
      {
        ok: false,
        database: "error",
        error: `Could not reach Supabase: ${message}`,
      },
      { status: 502 }
    );
  }
}
