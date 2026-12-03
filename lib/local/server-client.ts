// Server-only: Supabase-compatible subset for route handlers in local mode.
import fs from "node:fs";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "../mode";
import { LocalQueryBuilder } from "./query-builder";
import { filePath, runQuery, userFromToken } from "./store";

export async function createLocalServerClient() {
  const user = await userFromToken((await cookies()).get(SESSION_COOKIE)?.value);
  const noUser = { data: null, error: { message: "Not signed in." } };
  return {
    auth: {
      getUser: async () => ({ data: { user }, error: null }),
      exchangeCodeForSession: async () => ({ data: null, error: null }),
    },
    from: (table: string) =>
      new LocalQueryBuilder(table, async (q) => (user ? runQuery(user.id, q) : noUser)),
    storage: {
      from: () => ({
        download: async (p: string) => {
          if (!user) return noUser;
          try {
            const fp = filePath(user.id, p);
            if (!fs.existsSync(fp)) return { data: null, error: { message: "File not found." } };
            return { data: new Blob([fs.readFileSync(fp)]), error: null };
          } catch (e) {
            return { data: null, error: { message: e instanceof Error ? e.message : "Error" } };
          }
        },
      }),
    },
  };
}
