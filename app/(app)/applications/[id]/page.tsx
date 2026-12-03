"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ApplicationForm } from "@/components/application-form";
import { useData } from "@/components/data-provider";
import { GeneratePrep } from "@/components/generate-prep";
import { InterviewForm } from "@/components/interview-form";
import { PrepPlanView } from "@/components/prep-plan";
import { Empty, ErrorNote, Modal, postJSON, Spinner, StageBadge, useAIStatus } from "@/components/ui";
import { EMAIL_PURPOSES } from "@/lib/email-templates";
import { getSupabase } from "@/lib/supabase/client";
import type { Interview } from "@/lib/types";
import { buildICS, cn, downloadFile, errMsg, fmtDate, fmtDateTime, isAssessmentRound } from "@/lib/utils";

const IV_STATUS_CLS: Record<string, string> = {
  Scheduled: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  Completed: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  "Awaiting Feedback": "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  Passed: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  Failed: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  Rescheduled: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300",
  Cancelled: "bg-zinc-100 text-zinc-500 line-through dark:bg-zinc-800",
};

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs muted">{label}</p>
      <div className="mt-0.5 text-sm">{children || "—"}</div>
    </div>
  );
}

export default function ApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { applications, interviews, resumes, stages, plans, reload, patch } = useData();
  const app = applications.find((a) => a.id === id);
  const [tab, setTab] = useState<"overview" | "interviews" | "prep">("overview");
  const [editing, setEditing] = useState(false);
  const [ivModal, setIvModal] = useState<{ open: boolean; iv?: Interview; round?: string }>({ open: false });
  const [followUp, setFollowUp] = useState<{ open: boolean; text: string; busy: boolean; purpose: string; source?: string }>({ open: false, text: "", busy: false, purpose: "status" });
  const [error, setError] = useState<string | null>(null);
  const ai = useAIStatus();

  if (!app) {
    return <Empty title="Application not found"><Link href="/applications" className="btn mt-2">Back to applications</Link></Empty>;
  }

  const rounds = interviews
    .filter((i) => i.application_id === app.id)
    .sort((a, b) => (a.scheduled_at ?? a.created_at).localeCompare(b.scheduled_at ?? b.created_at));
  const appPlans = plans.filter((p) => p.application_id === app.id);
  const resume = resumes.find((r) => r.id === app.resume_id);
  const stageIdx = stages.findIndex((s) => s.name === app.status);
  const nextStage = stages[stageIdx + 1];

  const setStatus = async (status: string) => {
    patch((d) => ({ ...d, applications: d.applications.map((a) => (a.id === app.id ? { ...a, status } : a)) }));
    const { error } = await getSupabase().from("applications").update({ status, updated_at: new Date().toISOString() }).eq("id", app.id);
    if (error) { setError(errMsg(error)); await reload(); }
  };

  const del = async () => {
    if (!confirm(`Delete the application for ${app.company}? This also deletes its interview rounds and prep plans.`)) return;
    const { error } = await getSupabase().from("applications").delete().eq("id", app.id);
    if (error) return setError(errMsg(error));
    await reload();
    router.push("/applications");
  };

  const delRound = async (iv: Interview) => {
    if (!confirm(`Delete ${iv.round}?`)) return;
    const { error } = await getSupabase().from("interviews").delete().eq("id", iv.id);
    if (error) return setError(errMsg(error));
    await reload();
  };

  const draftFollowUp = async (mode: "ai" | "manual") => {
    setFollowUp((f) => ({ ...f, busy: true, open: true }));
    try {
      const r = await postJSON<{ text: string; source: string }>("/api/ai/followup", { applicationId: app.id, purpose: followUp.purpose, mode });
      setFollowUp((f) => ({ ...f, text: r.text, source: r.source, busy: false }));
    } catch (e) {
      setFollowUp((f) => ({ ...f, busy: false, text: `⚠ ${errMsg(e)}` }));
    }
  };

  const icsFor = (iv: Interview) =>
    downloadFile(
      `${app.company}-${iv.round}.ics`.replace(/[^\w.-]+/g, "_"),
      buildICS([{ uid: iv.id, title: `${iv.round} — ${app.company}`, start: iv.scheduled_at!, allDay: false, description: [iv.instructions, iv.meeting_link].filter(Boolean).join("\n"), url: iv.meeting_link }]),
      "text/calendar",
    );

  return (
    <>
      <div className="mb-1 text-sm"><Link href="/applications" className="muted hover:underline">← Applications</Link></div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{app.company}</h1>
          <p className="muted">{app.job_title}{app.location && ` · ${app.location}`}{app.work_mode && ` · ${app.work_mode}`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Application status" className="input w-auto" value={app.status} onChange={(e) => setStatus(e.target.value)}>
            {stages.map((s) => <option key={s.id}>{s.name}</option>)}
          </select>
          {nextStage && <button className="btn" onClick={() => setStatus(nextStage.name)}>Move to {nextStage.name} →</button>}
          <button className="btn" onClick={() => setFollowUp((f) => ({ ...f, open: true, text: "" }))}>✉ Follow-up message</button>
          <button className="btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn btn-ghost text-red-600" onClick={del}>Delete</button>
        </div>
      </div>
      <ErrorNote msg={error} />

      <div className="mb-5 flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {([["overview", "Overview"], ["interviews", `Interview rounds (${rounds.length})`], ["prep", `Interview prep (${appPlans.length})`]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === k ? "border-violet-500 font-medium" : "border-transparent muted hover:text-zinc-900 dark:hover:text-white")}>
            {l}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card space-y-4 p-5 lg:col-span-2">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Info label="Status"><StageBadge name={app.status} /></Info>
              <Info label="Applied">{fmtDate(app.applied_date)}</Info>
              <Info label="Follow-up">{fmtDate(app.follow_up_date)}</Info>
              <Info label="Expected salary">{app.expected_salary}</Info>
              <Info label="Work mode">{app.work_mode}</Info>
              <Info label="Location">{app.location}</Info>
            </div>
            {app.job_url && <Info label="Job posting"><a href={app.job_url} target="_blank" rel="noreferrer" className="break-all text-violet-600 hover:underline dark:text-violet-400">{app.job_url}</a></Info>}
            <Info label="Job description"><p className="max-h-80 overflow-y-auto whitespace-pre-wrap">{app.job_description}</p></Info>
            <Info label="Notes"><p className="whitespace-pre-wrap">{app.notes}</p></Info>
          </div>
          <div className="space-y-4">
            <div className="card space-y-3 p-5">
              <h3 className="text-sm font-semibold">Recruiter</h3>
              <Info label="Name">{app.recruiter_name}</Info>
              <Info label="Email">{app.recruiter_email && <a className="text-violet-600 hover:underline dark:text-violet-400" href={`mailto:${app.recruiter_email}`}>{app.recruiter_email}</a>}</Info>
              <Info label="Phone">{app.recruiter_phone}</Info>
            </div>
            <div className="card space-y-3 p-5">
              <h3 className="text-sm font-semibold">Resume</h3>
              <Info label="Resume used">{resume ? <Link href="/resumes" className="hover:underline">{resume.name}</Link> : null}</Info>
              <Info label="Shared with recruiter">{app.resume_shared ? "✓ Yes" : "No"}</Info>
            </div>
          </div>
        </div>
      )}

      {tab === "interviews" && (
        <div>
          <div className="mb-4 flex justify-end">
            <button className="btn btn-primary" onClick={() => setIvModal({ open: true, round: nextStage?.name })}>+ Add interview round</button>
          </div>
          {rounds.length === 0 ? (
            <Empty title="No interview rounds yet">Add rounds as they get scheduled to build this company&apos;s interview history.</Empty>
          ) : (
            <ol className="relative space-y-4 border-l border-zinc-200 pl-6 dark:border-zinc-800">
              {rounds.map((iv) => (
                <li key={iv.id} className="relative">
                  <span className={cn("absolute -left-[31px] top-4 h-3 w-3 rounded-full ring-4 ring-white dark:ring-zinc-950", iv.status === "Passed" ? "bg-green-500" : iv.status === "Failed" ? "bg-red-500" : iv.status === "Scheduled" ? "bg-violet-500" : "bg-zinc-400")} />
                  <div className="card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium">{iv.round}</h3>
                        <span className={cn("badge", IV_STATUS_CLS[iv.status])}>{iv.status}</span>
                        {isAssessmentRound(iv.round) && <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Assessment</span>}
                      </div>
                      <div className="flex gap-1">
                        {iv.scheduled_at && <button className="btn btn-ghost text-xs" onClick={() => icsFor(iv)}>📅 .ics</button>}
                        <button className="btn btn-ghost text-xs" onClick={() => setIvModal({ open: true, iv })}>Edit</button>
                        <button className="btn btn-ghost text-xs text-red-600" onClick={() => delRound(iv)}>Delete</button>
                      </div>
                    </div>
                    <div className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
                      <Info label="When">{fmtDateTime(iv.scheduled_at)}</Info>
                      <Info label="Interviewer">{iv.interviewer}</Info>
                      <Info label="Meeting">{iv.meeting_link && <a href={iv.meeting_link} target="_blank" rel="noreferrer" className="text-violet-600 hover:underline dark:text-violet-400">Join link</a>}</Info>
                    </div>
                    {iv.instructions && <div className="mt-3"><Info label="Instructions"><p className="whitespace-pre-wrap">{iv.instructions}</p></Info></div>}
                    {iv.questions && <div className="mt-3"><Info label="Questions asked"><ul className="list-disc pl-5">{iv.questions.split("\n").filter(Boolean).map((q, i) => <li key={i}>{q}</li>)}</ul></Info></div>}
                    {iv.feedback && <div className="mt-3"><Info label="Feedback"><p className="whitespace-pre-wrap">{iv.feedback}</p></Info></div>}
                    {iv.next_action && <div className="mt-3"><Info label="Next action">{iv.next_action}</Info></div>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {tab === "prep" && (
        <div className="space-y-5">
          <div className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Generate a preparation plan</h3>
            <GeneratePrep app={app} />
          </div>
          {appPlans.length === 0 && <Empty title="No preparation plans yet">Generate one above for your next round.</Empty>}
          {appPlans.map((p) => (
            <div key={p.id} className="card p-5">
              <div className="mb-2 flex justify-end">
                <button
                  className="btn btn-ghost text-xs text-red-600"
                  onClick={async () => {
                    if (!confirm("Delete this prep plan and its progress?")) return;
                    const { error } = await getSupabase().from("prep_plans").delete().eq("id", p.id);
                    if (error) setError(errMsg(error));
                    await reload();
                  }}
                >
                  Delete plan
                </button>
              </div>
              <PrepPlanView plan={p} />
            </div>
          ))}
        </div>
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit application" wide>
        <ApplicationForm initial={app} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />
      </Modal>
      <Modal open={ivModal.open} onClose={() => setIvModal({ open: false })} title={ivModal.iv ? "Edit interview round" : "Add interview round"} wide>
        {ivModal.open && <InterviewForm applicationId={app.id} initial={ivModal.iv} defaultRound={ivModal.round} onDone={() => setIvModal({ open: false })} />}
      </Modal>
      <Modal open={followUp.open} onClose={() => setFollowUp((f) => ({ ...f, open: false }))} title="Recruiter follow-up message">
        <div className="space-y-3">
          <select
            className="input"
            aria-label="Email purpose"
            value={followUp.purpose}
            onChange={(e) => setFollowUp((f) => ({ ...f, purpose: e.target.value, text: "" }))}
          >
            {EMAIL_PURPOSES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={followUp.busy || !ai?.configured} onClick={() => draftFollowUp("ai")}>✦ Draft with AI</button>
            <button className="btn" disabled={followUp.busy} onClick={() => draftFollowUp("manual")}>Use template</button>
          </div>
          {followUp.busy && <Spinner label="Drafting…" />}
          {followUp.text && (
            <>
              <textarea className="input min-h-56 font-mono text-xs" value={followUp.text} onChange={(e) => setFollowUp((f) => ({ ...f, text: e.target.value }))} />
              <div className="flex justify-end gap-2">
                <button className="btn" onClick={() => navigator.clipboard.writeText(followUp.text)}>Copy</button>
                {app.recruiter_email && (
                  <a
                    className="btn btn-primary"
                    href={`mailto:${app.recruiter_email}?subject=${encodeURIComponent(followUp.text.match(/^Subject:\s*(.*)$/m)?.[1] ?? "Follow-up")}&body=${encodeURIComponent(followUp.text.replace(/^Subject:.*\n+/m, ""))}`}
                  >
                    Open in email
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
