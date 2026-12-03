import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { LocalQuery } from "@/lib/local/query-builder";
import { runQuery, userFromToken } from "@/lib/local/store";
import { LOCAL_MODE, SESSION_COOKIE } from "@/lib/mode";

export async function POST(req: Request) {
  if (!LOCAL_MODE) return NextResponse.json({ error: "Local mode is disabled." }, { status: 404 });
  const user = await userFromToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ data: null, error: { message: "Your session expired. Please sign in again." } }, { status: 401 });
  try {
    const q = (await req.json()) as LocalQuery;
    return NextResponse.json(await runQuery(user.id, q));
  } catch (e) {
    return NextResponse.json({ data: null, error: { message: e instanceof Error ? e.message : "Database error." } }, { status: 500 });
  }
}
