import { connection, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Called once a day by Vercel Cron (vercel.json). Shop pages are served from cache, so on quiet weeks
 * the database sees no traffic and Supabase's free plan pauses it. One tiny read counts as activity.
 * No secret needed: it reads one public row, the same data any shop visitor can see.
 */
export async function GET() {
  await connection();
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 503 });

  const { error } = await createPublicClient().from("categories").select("id").limit(1);
  // The message can be a whole HTML error page when the project is paused; the status is enough here.
  if (error) return NextResponse.json({ ok: false, error: "Database unreachable" }, { status: 502 });
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
