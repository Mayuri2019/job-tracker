"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { INTERVIEW_STATUSES, type Interview, type InterviewStatus } from "@/lib/types";
import { errMsg, toLocalInput } from "@/lib/utils";
import { useData } from "./data-provider";
import { ErrorNote, Field } from "./ui";

export function InterviewForm({ applicationId, initial, defaultRound, onDone }: {
  applicationId: string;
  initial?: Interview;
  defaultRound?: string;
  onDone: () => void;
}) {
  const { stages, user, reload } = useData();
  const [f, setF] = useState({
    round: initial?.round ?? defaultRound ?? stages[0]?.name ?? "",
    scheduled_at: toLocalInput(initial?.scheduled_at),
    interviewer: initial?.interviewer ?? "",
    meeting_link: initial?.meeting_link ?? "",
    instructions: initial?.instructions ?? "",
    status: (initial?.status ?? "Scheduled") as InterviewStatus,
    questions: initial?.questions ?? "",
    feedback: initial?.feedback ?? "",
    next_action: initial?.next_action ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bind = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value })),
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.round.trim()) return setError("Round is required.");
    if (f.meeting_link && !/^https?:\/\//i.test(f.meeting_link)) return setError("Meeting link must start with http:// or https://");
    setBusy(true);
    setError(null);
    const row = {
      round: f.round.trim(),
      scheduled_at: f.scheduled_at ? new Date(f.scheduled_at).toISOString() : null,
      interviewer: f.interviewer || null,
      meeting_link: f.meeting_link || null,
      instructions: f.instructions || null,
      status: f.status,
      questions: f.questions || null,
      feedback: f.feedback || null,
      next_action: f.next_action || null,
    };
    const sb = getSupabase();
    const res = initial
      ? await sb.from("interviews").update(row).eq("id", initial.id)
      : await sb.from("interviews").insert({ ...row, application_id: applicationId, user_id: user!.id });
    if (!res.error) await sb.from("applications").update({ updated_at: new Date().toISOString() }).eq("id", applicationId);
    setBusy(false);
    if (res.error) return setError(errMsg(res.error));
    await reload();
    onDone();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Interview round *">
          <input className="input" list="round-options" required {...bind("round")} />
          <datalist id="round-options">{stages.map((s) => <option key={s.id} value={s.name} />)}</datalist>
        </Field>
        <Field label="Date & time (or assessment deadline)"><input className="input" type="datetime-local" {...bind("scheduled_at")} /></Field>
        <Field label="Interviewer"><input className="input" {...bind("interviewer")} /></Field>
        <Field label="Status">
          <select className="input" {...bind("status")}>{INTERVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Meeting link" className="sm:col-span-2"><input className="input" type="url" placeholder="https://meet…" {...bind("meeting_link")} /></Field>
        <Field label="Instructions" className="sm:col-span-2"><textarea className="input min-h-16" {...bind("instructions")} /></Field>
        <Field label="Questions asked (one per line — saved to your question bank)" className="sm:col-span-2">
          <textarea className="input min-h-24" {...bind("questions")} />
        </Field>
        <Field label="Feedback" className="sm:col-span-2"><textarea className="input min-h-16" {...bind("feedback")} /></Field>
        <Field label="Next action" className="sm:col-span-2"><input className="input" {...bind("next_action")} /></Field>
      </div>
      <ErrorNote msg={error} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save round" : "Add round"}</button>
      </div>
    </form>
  );
}
