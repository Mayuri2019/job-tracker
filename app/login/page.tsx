"use client";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/icons";
import { ErrorNote } from "@/components/ui";
import { LOCAL_MODE } from "@/lib/mode";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { errMsg } from "@/lib/utils";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read error from redirect URL once
    if (e) setError(e);
  }, []);

  if (!supabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <h1 className="text-xl font-semibold">Setup required</h1>
        <p className="muted mt-2 text-sm">
          Supabase is not configured. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to
          your environment, run <code>supabase/schema.sql</code> in the Supabase SQL editor, then restart the app. See README.md.
        </p>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const sb = getSupabase();
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = "/dashboard";
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) throw error;
        if (data.session) window.location.href = "/dashboard";
        else setInfo("Check your inbox to confirm your email, then sign in.");
      } else {
        const { error } = await sb.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) throw error;
        setInfo("Magic link sent — check your inbox.");
      }
    } catch (err) {
      const m = errMsg(err);
      setError(m === "Invalid login credentials" ? "Incorrect email or password." : m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div className="hero-gradient pointer-events-none absolute -top-40 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full opacity-30 blur-3xl" aria-hidden />
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <LogoMark className="h-11 w-11" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">JOB TRACKER</h1>
            <p className="muted text-sm">Applications, interviews & AI-powered prep</p>
          </div>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6 shadow-2xl">
          <div className="seg grid w-full auto-cols-fr grid-flow-col">
            {(LOCAL_MODE ? (["signin", "signup"] as const) : (["signin", "signup", "magic"] as const)).map((m) => (
              <button
                key={m}
                type="button"
                data-active={mode === m}
                onClick={() => setMode(m)}
              >
                {m === "signin" ? "Sign in" : m === "signup" ? "Sign up" : "Magic link"}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="label">Email</span>
            <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== "magic" && (
            <label className="block">
              <span className="label">Password</span>
              <input
                className="input"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <ErrorNote msg={error} />
          {info && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950/50 dark:text-green-300">{info}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send magic link"}
          </button>
        </form>
        <p className="muted mt-4 text-center text-xs">
          {LOCAL_MODE ? "Local mode — data is stored on this computer in src/.data." : "Your data is private and visible only to you."}
        </p>
      </div>
    </div>
  );
}
