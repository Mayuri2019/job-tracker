"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { Application, WorkMode } from "@/lib/types";
import { errMsg, todayISO } from "@/lib/utils";
import { useData } from "./data-provider";
import { ErrorNote, Field } from "./ui";

type FormState = Omit<Application, "id" | "user_id" | "created_at" | "updated_at">;

const blank = (firstStage: string): FormState => ({
  company: "", job_title: "", job_description: "", job_url: "", applied_date: todayISO(), location: "",
  work_mode: null, recruiter_name: "", recruiter_email: "", recruiter_phone: "", expected_salary: "",
  resume_id: null, resume_shared: false, status: firstStage, follow_up_date: null, notes: "",
});

export function ApplicationForm({ initial, onSaved, onCancel }: {
  initial?: Application;
  onSaved: (app: Application) => void;
  onCancel?: () => void;
}) {
  const { stages, resumes, user, reload } = useData();
  const [f, setF] = useState<FormState>(() => (initial ? { ...initial } : blank(stages[0]?.name ?? "Applied")));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const txt = (k: keyof FormState) => ({
    value: (f[k] as string | null) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never),
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.company.trim() || !f.job_title.trim()) return setError("Company and job title are required.");
    if (f.job_url && !/^https?:\/\//i.test(f.job_url)) return setError("Job URL must start with http:// or https://");
    setBusy(true);
    setError(null);
    const clean = Object.fromEntries(
      Object.entries(f).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v]),
    ) as FormState;
    clean.company = f.company.trim();
    clean.job_title = f.job_title.trim();
    clean.status = f.status;
    const sb = getSupabase();
    const res = initial
      ? await sb.from("applications").update({ ...clean, updated_at: new Date().toISOString() }).eq("id", initial.id).select().single()
      : await sb.from("applications").insert({ ...clean, user_id: user!.id }).select().single();
    setBusy(false);
    if (res.error) return setError(errMsg(res.error));
    await reload();
    onSaved(res.data as Application);
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company *"><input className="input" name="company" required {...txt("company")} /></Field>
        <Field label="Job title *"><input className="input" name="job_title" required {...txt("job_title")} /></Field>
        <Field label="Current status">
          <select className="input" name="status" value={f.status} onChange={(e) => set("status", e.target.value)}>
            {stages.map((s) => <option key={s.id}>{s.name}</option>)}
            {!stages.some((s) => s.name === f.status) && <option>{f.status}</option>}
          </select>
        </Field>
        <Field label="Application date"><input className="input" type="date" {...txt("applied_date")} /></Field>
        <Field label="Location"><input className="input" placeholder="e.g. Pune, India" {...txt("location")} /></Field>
        <Field label="Work mode">
          <select className="input" value={f.work_mode ?? ""} onChange={(e) => set("work_mode", (e.target.value || null) as WorkMode | null)}>
            <option value="">—</option><option>Remote</option><option>Hybrid</option><option>On-site</option>
          </select>
        </Field>
        <Field label="Job posting URL" className="sm:col-span-2"><input className="input" type="url" placeholder="https://…" {...txt("job_url")} /></Field>
        <Field label="Job description" className="sm:col-span-2">
          <textarea className="input min-h-32" placeholder="Paste the job description — used to tailor interview prep" {...txt("job_description")} />
        </Field>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">Recruiter</legend>
        <Field label="Name"><input className="input" {...txt("recruiter_name")} /></Field>
        <Field label="Email"><input className="input" type="email" {...txt("recruiter_email")} /></Field>
        <Field label="Phone"><input className="input" {...txt("recruiter_phone")} /></Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Expected salary"><input className="input" placeholder="e.g. 35 LPA" {...txt("expected_salary")} /></Field>
        <Field label="Resume used">
          <select className="input" value={f.resume_id ?? ""} onChange={(e) => set("resume_id", e.target.value || null)}>
            <option value="">— none —</option>
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="Follow-up date"><input className="input" type="date" {...txt("follow_up_date")} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-3">
          <input type="checkbox" checked={f.resume_shared} onChange={(e) => set("resume_shared", e.target.checked)} className="h-4 w-4 accent-violet-600" />
          Resume uploaded / shared with the recruiter
        </label>
        <Field label="Notes" className="sm:col-span-3"><textarea className="input min-h-20" {...txt("notes")} /></Field>
      </div>

      <ErrorNote msg={error} />
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save changes" : "Create application"}</button>
      </div>
    </form>
  );
}
