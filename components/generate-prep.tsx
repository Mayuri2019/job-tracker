"use client";
import { useState } from "react";
import type { Application, PrepPlan } from "@/lib/types";
import { useData } from "./data-provider";
import { ErrorNote, Field, postJSON, Spinner, useAIStatus } from "./ui";

export function GeneratePrep({ app, onCreated }: { app: Application; onCreated?: (p: PrepPlan) => void }) {
  const { stages, interviews, reload } = useData();
  const ai = useAIStatus();
  const upcoming = interviews
    .filter((i) => i.application_id === app.id && i.status === "Scheduled")
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))[0];
  const [round, setRound] = useState(upcoming?.round ?? app.status);
  const [busy, setBusy] = useState<"ai" | "manual" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (mode: "ai" | "manual") => {
    setBusy(mode);
    setError(null);
    try {
      const iv = interviews.find((i) => i.application_id === app.id && i.round === round && i.status === "Scheduled");
      const { plan } = await postJSON<{ plan: PrepPlan }>("/api/ai/prep", { applicationId: app.id, round, interviewId: iv?.id ?? null, mode });
      await reload();
      onCreated?.(plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate plan.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Prepare for round" className="min-w-48 flex-1">
          <input className="input" list="prep-rounds" value={round} onChange={(e) => setRound(e.target.value)} />
          <datalist id="prep-rounds">{stages.map((s) => <option key={s.id} value={s.name} />)}</datalist>
        </Field>
        <button className="btn btn-primary" disabled={!!busy || !ai?.configured || !round} onClick={() => run("ai")} title={ai?.configured ? `Uses ${ai.model}` : "Set OPENAI_API_KEY or ANTHROPIC_API_KEY to enable"}>
          ✦ Generate with AI
        </button>
        <button className="btn" disabled={!!busy || !round} onClick={() => run("manual")}>Manual plan</button>
      </div>
      {busy && <Spinner label={busy === "ai" ? "AI is building your tailored plan (can take up to a minute)…" : "Building plan…"} />}
      {ai && !ai.configured && <p className="text-xs muted">AI mode is off — add <code>OPENAI_API_KEY</code> (or <code>ANTHROPIC_API_KEY</code>) to enable it. Manual mode builds a plan from the job description keywords.</p>}
      {!app.job_description && <p className="text-xs text-amber-700 dark:text-amber-400">Tip: add the job description to this application for a much better tailored plan.</p>}
      <ErrorNote msg={error} />
    </div>
  );
}
