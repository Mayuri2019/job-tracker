"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { GeneratePrep } from "@/components/generate-prep";
import { planProgress, PrepPlanView } from "@/components/prep-plan";
import { Empty, Field, PageHeader, ProgressBar } from "@/components/ui";
import { CLOSED_STAGES } from "@/lib/constants";

export default function PrepPage() {
  const { applications, plans, topics } = useData();
  const [openPlan, setOpenPlan] = useState<string | null>(plans[0]?.id ?? null);
  const active = applications.filter((a) => !CLOSED_STAGES.includes(a.status));
  const [appId, setAppId] = useState(active[0]?.id ?? "");
  const selectedApp = applications.find((a) => a.id === appId);

  const overall = planProgress(topics);
  const counts = useMemo(() => ({
    done: topics.filter((t) => t.status === "Completed").length,
    ip: topics.filter((t) => t.status === "In Progress").length,
    ns: topics.filter((t) => t.status === "Not Started").length,
    high: topics.filter((t) => t.priority === "High" && t.status !== "Completed").length,
  }), [topics]);

  return (
    <>
      <PageHeader title="Interview preparation" sub="Tailored plans per company and round, with progress tracking" />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="card p-4 sm:col-span-2">
          <p className="text-xs muted">Overall preparation progress</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{Math.round(overall)}%</p>
          <ProgressBar value={overall} className="mt-2" />
        </div>
        <div className="card p-4 text-sm">
          <p className="text-xs muted">Topics</p>
          <p className="mt-1"><span className="font-semibold text-green-600">{counts.done}</span> completed · <span className="font-semibold text-amber-600">{counts.ip}</span> in progress · {counts.ns} not started</p>
        </div>
        <div className="card p-4">
          <p className="text-xs muted">High-priority topics left</p>
          <p className="mt-1 text-2xl font-semibold text-red-600 tabular-nums">{counts.high}</p>
        </div>
      </div>

      <div className="card mb-5 p-5">
        <h2 className="mb-3 text-sm font-semibold">New preparation plan</h2>
        {applications.length === 0 ? (
          <p className="text-sm muted">Add an application first.</p>
        ) : (
          <div className="space-y-3">
            <Field label="Application">
              <select className="input" value={appId} onChange={(e) => setAppId(e.target.value)}>
                {applications.map((a) => <option key={a.id} value={a.id}>{a.company} — {a.job_title} ({a.status})</option>)}
              </select>
            </Field>
            {selectedApp && <GeneratePrep key={selectedApp.id} app={selectedApp} onCreated={(p) => setOpenPlan(p.id)} />}
          </div>
        )}
      </div>

      {plans.length === 0 ? (
        <Empty title="No preparation plans yet" />
      ) : (
        <div className="space-y-3">
          {plans.map((p) => {
            const app = applications.find((a) => a.id === p.application_id);
            const pt = topics.filter((t) => t.plan_id === p.id);
            const prog = planProgress(pt);
            const open = openPlan === p.id;
            return (
              <div key={p.id} className="card">
                <button className="flex w-full flex-wrap items-center gap-3 p-4 text-left" onClick={() => setOpenPlan(open ? null : p.id)}>
                  <span className="text-xs">{open ? "▼" : "▶"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{app?.company ?? "Unknown"}</span>
                    <span className="muted"> · {p.round}</span>
                    <span className="ml-2 text-xs muted">{p.source === "ai" ? "✦ AI" : "Manual"}</span>
                  </span>
                  <span className="flex w-40 items-center gap-2 text-xs"><ProgressBar value={prog} /><span className="tabular-nums">{Math.round(prog)}%</span></span>
                </button>
                {open && (
                  <div className="border-t border-zinc-200 p-5 dark:border-zinc-800">
                    {app && <Link href={`/applications/${app.id}`} className="mb-3 inline-block text-xs text-violet-600 hover:underline dark:text-violet-400">Open application →</Link>}
                    <PrepPlanView plan={p} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
