import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getDashboardData();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown error";
    console.error("[api/dashboard] Error loading dashboard:", detail);
    return NextResponse.json(
      {
        error: "Could not load dashboard data from Supabase.",
        detail,
      },
      { status: 502 }
    );
  }
}
