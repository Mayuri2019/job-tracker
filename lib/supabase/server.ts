import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createLocalServerClient } from "../local/server-client";
import { LOCAL_MODE } from "../mode";

function createSupabaseServer(url: string, key: string, store: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a context where cookies are read-only; proxy refreshes sessions */
        }
      },
    },
  });
}

/** Data client bound to the current user's session (RLS / per-user isolation applies). */
export async function getServerSupabase() {
  if (LOCAL_MODE) {
    // Local JSON database implements the subset of the Supabase API used by the API routes.
    return (await createLocalServerClient()) as unknown as ReturnType<typeof createSupabaseServer>;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured on the server.");
  return createSupabaseServer(url, key, await cookies());
}
