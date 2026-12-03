import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { signIn, signOut, signUp, userFromToken } from "@/lib/local/store";
import { LOCAL_MODE, SESSION_COOKIE } from "@/lib/mode";

const notLocal = () => NextResponse.json({ error: "Local mode is disabled." }, { status: 404 });

export async function GET() {
  if (!LOCAL_MODE) return notLocal();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return NextResponse.json({ user: await userFromToken(token) });
}

export async function POST(req: Request) {
  if (!LOCAL_MODE) return notLocal();
  const store = await cookies();
  let body: { action?: string; email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    if (body.action === "signout") {
      const token = store.get(SESSION_COOKIE)?.value;
      if (token) await signOut(token);
      store.delete(SESSION_COOKIE);
      return NextResponse.json({ ok: true });
    }
    if (!body.email || !body.password) return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    const { user, token } = body.action === "signup" ? await signUp(body.email, body.password) : await signIn(body.email, body.password);
    store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
    return NextResponse.json({ user });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Authentication failed." }, { status: 400 });
  }
}
