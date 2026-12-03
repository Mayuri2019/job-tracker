"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createLocalBrowserClient } from "../local/browser-client";
import { LOCAL_MODE } from "../mode";

let client: SupabaseClient | null = null;

export function supabaseConfigured() {
  return LOCAL_MODE || Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Returns the data client: local JSON database in local mode, otherwise Supabase. */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (LOCAL_MODE) {
    // The local client implements the subset of the Supabase API this app uses.
    client = createLocalBrowserClient() as unknown as SupabaseClient;
    return client;
  }
  if (!supabaseConfigured()) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see README).",
    );
  }
  client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}
