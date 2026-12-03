"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { Empty, ErrorNote, PageHeader, StageBadge } from "@/components/ui";
import { CLOSED_STAGES, colorFor } from "@/lib/constants";
import { getSupabase } from "@/lib/supabase/client";
import type { Application } from "@/lib/types";
import { applicationsToCSV, cn, downloadFile, errMsg, fmtDate, todayISO } from "@/lib/utils";

type View = "table" | "kanban";

export default function ApplicationsPage() {
  const { applications, stages, interviews, resumes, patch, reload } = useData();
  const router = useRouter();
  const [view, setView] = useState<View>("table");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("");
  const [hideClosed, setHideClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    try {
      const v = localStorage.getItem("apps-view");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore per-viewer preferences once
      if (v === "kanban" || v === "table") setView(v);
    } catch {}
    if (p.get("status")) setStatus(p.get("status")!);
    if (p.get("q")) setQ(p.get("q")!);
    // Sidebar search while already on this page
    const onSearch = (e: Event) => setQ((e as CustomEvent<string>).detail);
    window.addEventListener("app-search", onSearch);
    return () => window.removeEventListener("app-search", onSearch);
  }, []);

  const switchView = (v: View) => {
    setView(v);
    try { localStorage.setItem("apps-view", v); } catch {}
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return applications.filter((a) => {
      if (status && a.status !== status) return false;
      if (mode && a.work_mode !== mode) return false;
      if (hideClosed && CLOSED_STAGES.includes(a.status)) return false;
      if (!term) return true;
      return [a.company, a.job_title, a.location, a.recruiter_name, a.notes, a.job_description]
        .some((x) => x?.toLowerCase().includes(term));
    });
  }, [applications, q, status, mode, hideClosed]);

  const moveTo = async (app: Application, stage: string) => {
    if (app.status === stage) return;
    patch((d) => ({ ...d, applications: d.applications.map((a) => (a.id === app.id ? { ...a, status: stage } : a)) }));
    const { error } = await getSupabase().from("applications").update({ status: stage, updated_at: new Date().toISOString() }).eq("id", app.id);
    if (error) {
      setError(errMsg(error));
      await reload();
    }
  };

  const exportCSV = () =>
    downloadFile(`job-applications-${todayISO()}.csv`, applicationsToCSV(filtered, resumes, interviews), "text/csv;charset=utf-8");

  const nextInterview = (id: string) =>
    interviews.find((i) => i.application_id === id && i.status === "Scheduled" && i.scheduled_at && new Date(i.scheduled_at) >= new Date());

  return (
    <>
      <PageHeader
        title="Applications"
        sub={`${filtered.length} of ${applications.length} applications`}
        actions={
          <>
            <div className="seg">
              {(["table", "kanban"] as const).map((v) => (
                <button key={v} data-active={view === v} onClick={() => switchView(v)}>
                  {v === "table" ? "Table" : "Kanban"}
                </button>
              ))}
            </div>
            <button className="btn" onClick={exportCSV} disabled={!filtered.length}>⬇ Export CSV</button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Search company, role, recruiter, notes…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search applications" />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {stages.map((s) => <option key={s.id}>{s.name}</option>)}
        </select>
        <select className="input w-auto" value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Filter by work mode">
          <option value="">All work modes</option><option>Remote</option><option>Hybrid</option><option>On-site</option>
        </select>
        <label className="flex items-center gap-2 text-sm muted">
          <input type="checkbox" className="accent-violet-600" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} /> Hide closed
        </label>
      </div>
      <ErrorNote msg={error} />

      {applications.length === 0 ? (
        <Empty title="No applications yet"><Link href="/applications/new" className="btn btn-primary mt-2">+ Add application</Link></Empty>
      ) : view === "table" ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="border-b border-zinc-200 text-left text-xs muted dark:border-zinc-800">
              <tr>
                {["Company", "Role", "Status", "Applied", "Mode", "Next interview", "Follow-up", "Resume"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filtered.map((a) => {
                const ni = nextInterview(a.id);
                const overdue = a.follow_up_date && a.follow_up_date < todayISO() && !CLOSED_STAGES.includes(a.status);
                return (
                  <tr key={a.id} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50" onClick={() => router.push(`/applications/${a.id}`)}>
                    <td className="px-4 py-2.5 font-medium">{a.company}</td>
                    <td className="px-4 py-2.5">{a.job_title}</td>
                    <td className="px-4 py-2.5"><StageBadge name={a.status} /></td>
                    <td className="px-4 py-2.5 muted">{fmtDate(a.applied_date)}</td>
                    <td className="px-4 py-2.5 muted">{a.work_mode ?? "—"}</td>
                    <td className="px-4 py-2.5">{ni ? <span className="text-violet-600 dark:text-violet-400">{ni.round} · {fmtDate(ni.scheduled_at)}</span> : <span className="muted">—</span>}</td>
                    <td className={cn("px-4 py-2.5", overdue ? "font-medium text-red-600" : "muted")}>{fmtDate(a.follow_up_date)}{overdue && " (overdue)"}</td>
                    <td className="px-4 py-2.5 muted">{resumes.find((r) => r.id === a.resume_id)?.name ?? "—"}{a.resume_shared && " ✓"}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center muted">No applications match your filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
          {stages.filter((s) => !status || s.name === status).map((s) => {
            const items = filtered.filter((a) => a.status === s.name);
            return (
              <div
                key={s.id}
                data-testid={`kanban-col-${s.name}`}
                onDragOver={(e) => { e.preventDefault(); setOverStage(s.name); }}
                onDragLeave={() => setOverStage(null)}
                onDrop={() => {
                  const app = applications.find((a) => a.id === dragId);
                  if (app) void moveTo(app, s.name);
                  setDragId(null);
                  setOverStage(null);
                }}
                className={cn(
                  "flex w-64 shrink-0 flex-col rounded-xl bg-zinc-50 p-2 dark:bg-zinc-900/60",
                  overStage === s.name && "ring-2 ring-violet-400",
                )}
              >
                <div className="mb-2 flex items-center gap-2 px-1.5 py-1 text-sm font-medium">
                  <span className={cn("h-2 w-2 rounded-full", colorFor(s.color).dot)} />
                  {s.name}
                  <span className="ml-auto text-xs muted">{items.length}</span>
                </div>
                <div className="flex min-h-16 flex-col gap-2">
                  {items.map((a) => (
                    <div
                      key={a.id}
                      draggable
                      onDragStart={() => setDragId(a.id)}
                      onDragEnd={() => setDragId(null)}
                      className={cn("card cursor-grab p-3 text-sm shadow-sm active:cursor-grabbing", dragId === a.id && "opacity-50")}
                    >
                      <Link href={`/applications/${a.id}`} className="font-medium hover:underline">{a.company}</Link>
                      <p className="text-xs muted">{a.job_title}</p>
                      <div className="mt-2 flex items-center justify-between text-xs muted">
                        <span>{a.work_mode ?? ""}</span>
                        {nextInterview(a.id) && <span className="text-violet-600 dark:text-violet-400">📅 {fmtDate(nextInterview(a.id)!.scheduled_at)}</span>}
                      </div>
                      {/* Keyboard / touch friendly fallback for moving cards */}
                      <select
                        aria-label={`Move ${a.company}`}
                        className="mt-2 w-full rounded border border-zinc-200 bg-transparent px-1 py-0.5 text-xs dark:border-zinc-700"
                        value={a.status}
                        onChange={(e) => moveTo(a, e.target.value)}
                      >
                        {stages.map((st) => <option key={st.id}>{st.name}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
