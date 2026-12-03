"use client";
import { LocalQueryBuilder, type LocalQuery, type LocalResult } from "./query-builder";

async function exec(q: LocalQuery): Promise<LocalResult> {
  const res = await fetch("/api/local/db", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(q) });
  try {
    return (await res.json()) as LocalResult;
  } catch {
    return { data: null, error: { message: `Database request failed (${res.status}).` } };
  }
}

async function authCall(body: Record<string, string>) {
  const res = await fetch("/api/local/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) return { data: { user: null, session: null }, error: { message: json.error ?? "Authentication failed." } };
  return { data: { user: json.user ?? null, session: json.user ? { user: json.user } : null }, error: null };
}

/** Supabase-compatible subset backed by the local JSON database. */
export function createLocalBrowserClient() {
  return {
    auth: {
      getUser: async () => {
        const res = await fetch("/api/local/auth", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        return { data: { user: json.user ?? null }, error: null };
      },
      signInWithPassword: ({ email, password }: { email: string; password: string }) => authCall({ action: "signin", email, password }),
      signUp: ({ email, password }: { email: string; password: string }) => authCall({ action: "signup", email, password }),
      signInWithOtp: async () => ({ data: null, error: { message: "Magic links are not available in local mode. Use email + password." } }),
      signOut: () => authCall({ action: "signout" }),
    },
    from: (table: string) => new LocalQueryBuilder(table, exec),
    storage: {
      from: () => ({
        upload: async (path: string, file: File) => {
          const fd = new FormData();
          fd.set("path", path);
          fd.set("file", file);
          const res = await fetch("/api/local/storage", { method: "POST", body: fd });
          const json = await res.json().catch(() => ({}));
          return res.ok ? { data: json.data, error: null } : { data: null, error: json.error ?? { message: "Upload failed." } };
        },
        createSignedUrl: async (path: string, _expires: number, opts?: { download?: string }) => {
          const qs = new URLSearchParams({ path });
          if (opts?.download) qs.set("download", opts.download);
          return { data: { signedUrl: `/api/local/storage?${qs}` }, error: null };
        },
        remove: async (paths: string[]) => {
          const res = await fetch("/api/local/storage", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paths }) });
          return res.ok ? { data: null, error: null } : { data: null, error: { message: "Delete failed." } };
        },
      }),
    },
  };
}
