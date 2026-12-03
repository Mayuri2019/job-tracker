"use client";
import { useEffect, useState } from "react";
import { colorFor } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useData } from "./data-provider";

export function Modal({
  open, onClose, title, children, wide,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className={cn("card my-8 w-full p-5 shadow-xl", wide ? "max-w-3xl" : "max-w-lg")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button className="btn btn-ghost px-2" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function StageBadge({ name }: { name: string }) {
  const { stageColor } = useData();
  return <span className={cn("badge", colorFor(stageColor(name)).badge)}>{name}</span>;
}

const PRIORITY_CLS = {
  High: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  Medium: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  Low: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
};
export function PriorityBadge({ p }: { p: "High" | "Medium" | "Low" }) {
  return <span className={cn("badge", PRIORITY_CLS[p])}>{p}</span>;
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800", className)}>
      <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${Math.round(value)}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-2 border-dashed p-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="muted text-sm">{children}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-violet-500" />
      {label}
    </span>
  );
}

export function ErrorNote({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
      {msg}
    </p>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="muted mt-0.5 text-sm">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Small hook: whether the server has an AI key configured. */
export function useAIStatus() {
  const [s, setS] = useState<{ configured: boolean; provider: string | null; model: string | null } | null>(null);
  useEffect(() => {
    fetch("/api/ai/status").then((r) => r.json()).then(setS).catch(() => setS({ configured: false, provider: null, model: null }));
  }, []);
  return s;
}

export async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON (e.g. timeout page) */
  }
  if (!res.ok) {
    const msg = (json as { error?: string } | null)?.error;
    throw new Error(msg || `Request failed (${res.status}). Please retry.`);
  }
  return json as T;
}
