"use client";
import { useState } from "react";
import { useData } from "@/components/data-provider";
import { ErrorNote, PageHeader } from "@/components/ui";
import { colorFor, DEFAULT_STAGES, STAGE_COLORS } from "@/lib/constants";
import { getSupabase } from "@/lib/supabase/client";
import type { Stage } from "@/lib/types";
import { cn, errMsg } from "@/lib/utils";

export default function SettingsPage() {
  const { stages, applications, user, reload } = useData();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<{ error: unknown } | void>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r && r.error) throw r.error;
    } catch (e) {
      setError(errMsg(e));
    }
    await reload();
    setBusy(false);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (stages.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setError("A stage with that name already exists.");
    setName("");
    void run(async () => getSupabase().from("stages").insert({ name: n, color: "pink", position: stages.length, user_id: user!.id }));
  };

  const rename = (s: Stage, newName: string) => {
    const n = newName.trim();
    if (!n || n === s.name) return;
    if (stages.some((x) => x.id !== s.id && x.name.toLowerCase() === n.toLowerCase())) return setError("A stage with that name already exists.");
    void run(async () => {
      const sb = getSupabase();
      const r1 = await sb.from("stages").update({ name: n }).eq("id", s.id);
      if (r1.error) return r1;
      // keep applications on this stage in sync
      return sb.from("applications").update({ status: n }).eq("status", s.name);
    });
  };

  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= stages.length) return;
    const a = stages[idx], b = stages[j];
    void run(async () => {
      const sb = getSupabase();
      const r = await sb.from("stages").update({ position: b.position }).eq("id", a.id);
      if (r.error) return r;
      return sb.from("stages").update({ position: a.position }).eq("id", b.id);
    });
  };

  const remove = (s: Stage) => {
    const n = applications.filter((a) => a.status === s.name).length;
    if (n) return setError(`"${s.name}" is used by ${n} application(s). Move them to another stage first.`);
    if (!confirm(`Delete stage "${s.name}"?`)) return;
    void run(async () => getSupabase().from("stages").delete().eq("id", s.id));
  };

  const reset = () => {
    if (!confirm("Restore missing default stages? Your custom stages are kept.")) return;
    void run(async () => {
      const missing = DEFAULT_STAGES.filter((d) => !stages.some((s) => s.name === d.name));
      if (!missing.length) return;
      return getSupabase().from("stages").insert(missing.map((m, i) => ({ ...m, position: stages.length + i, user_id: user!.id })));
    });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Pipeline settings" sub="Customise interview stages — every company runs a different process" actions={<button className="btn" onClick={reset} disabled={busy}>Restore defaults</button>} />
      <ErrorNote msg={error} />
      <div className="card mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
        {stages.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2 px-3 py-2" data-testid="stage-row">
            <div className="flex flex-col">
              <button className="text-xs muted hover:text-zinc-900 disabled:opacity-30 dark:hover:text-white" disabled={i === 0 || busy} onClick={() => move(i, -1)} aria-label={`Move ${s.name} up`}>▲</button>
              <button className="text-xs muted hover:text-zinc-900 disabled:opacity-30 dark:hover:text-white" disabled={i === stages.length - 1 || busy} onClick={() => move(i, 1)} aria-label={`Move ${s.name} down`}>▼</button>
            </div>
            <span className={cn("h-3 w-3 shrink-0 rounded-full", colorFor(s.color).dot)} />
            <input
              className="input flex-1 border-transparent bg-transparent hover:border-zinc-200 dark:bg-transparent dark:hover:border-zinc-700"
              defaultValue={s.name}
              aria-label={`Stage name ${s.name}`}
              onBlur={(e) => rename(s, e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <select
              className="rounded-md border border-zinc-200 bg-transparent px-1 py-1 text-xs dark:border-zinc-700"
              value={s.color}
              aria-label={`Color of ${s.name}`}
              onChange={(e) => run(async () => getSupabase().from("stages").update({ color: e.target.value }).eq("id", s.id))}
            >
              {STAGE_COLORS.map((c) => <option key={c}>{c}</option>)}
            </select>
            <span className="w-8 text-right text-xs muted">{applications.filter((a) => a.status === s.name).length}</span>
            <button className="btn btn-ghost px-2 text-xs text-red-600" onClick={() => remove(s)} aria-label={`Delete ${s.name}`}>✕</button>
          </div>
        ))}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input className="input" placeholder="New stage, e.g. System Design Round" value={name} onChange={(e) => setName(e.target.value)} aria-label="New stage name" />
        <button className="btn btn-primary" disabled={busy}>Add stage</button>
      </form>
    </div>
  );
}
