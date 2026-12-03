"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useData } from "@/components/data-provider";
import { Empty, ErrorNote, Field, Modal, PageHeader, postJSON, Spinner, useAIStatus } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import type { Resume } from "@/lib/types";
import { errMsg, fmtDate } from "@/lib/utils";

interface CompareResult { matchScore: number; summary: string; matchedSkills: string[]; missingSkills: string[]; suggestions: string[] }

const ALLOWED = /\.(pdf|docx?|txt|md)$/i;

export default function ResumesPage() {
  const { resumes, applications, user, reload } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; name: string; pdf: boolean } | null>(null);
  const [textEdit, setTextEdit] = useState<Resume | null>(null);
  const [text, setText] = useState("");
  const [cmp, setCmp] = useState<{ resumeId: string; appId: string; busy: boolean; result?: CompareResult; source?: string; error?: string }>({ resumeId: "", appId: "", busy: false });
  const ai = useAIStatus();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    const sb = getSupabase();
    try {
      for (const file of Array.from(files)) {
        if (!ALLOWED.test(file.name)) throw new Error(`${file.name}: only PDF, DOC/DOCX, TXT or MD files are supported.`);
        if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name}: file is larger than 10 MB.`);
        const path = `${user!.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await sb.storage.from("resumes").upload(path, file, { contentType: file.type || undefined });
        if (up.error) throw up.error;
        const resumeText = /\.(txt|md)$/i.test(file.name) ? await file.text() : null;
        const ins = await sb.from("resumes").insert({ user_id: user!.id, name: file.name, file_path: path, mime_type: file.type || null, size_bytes: file.size, resume_text: resumeText });
        if (ins.error) throw ins.error;
      }
      await reload();
    } catch (e) {
      const m = errMsg(e);
      setError(/bucket not found/i.test(m) ? "Storage bucket 'resumes' is missing. Run supabase/schema.sql." : m);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const signedUrl = async (r: Resume, download = false) => {
    const { data, error } = await getSupabase().storage.from("resumes").createSignedUrl(r.file_path, 300, download ? { download: r.name } : undefined);
    if (error || !data) throw error ?? new Error("Could not create link.");
    return data.signedUrl;
  };

  const open = async (r: Resume, download: boolean) => {
    try {
      const url = await signedUrl(r, download);
      if (download) window.location.href = url;
      else setPreview({ url, name: r.name, pdf: /\.pdf$/i.test(r.name) || r.mime_type === "application/pdf" });
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const remove = async (r: Resume) => {
    if (!confirm(`Delete ${r.name}? Applications using it will be unlinked.`)) return;
    const sb = getSupabase();
    await sb.storage.from("resumes").remove([r.file_path]);
    const { error } = await sb.from("resumes").delete().eq("id", r.id);
    if (error) setError(errMsg(error));
    await reload();
  };

  const saveText = async () => {
    if (!textEdit) return;
    const { error } = await getSupabase().from("resumes").update({ resume_text: text || null }).eq("id", textEdit.id);
    if (error) return setError(errMsg(error));
    setTextEdit(null);
    await reload();
  };

  const compare = async (mode: "ai" | "manual") => {
    setCmp((c) => ({ ...c, busy: true, result: undefined, error: undefined }));
    try {
      const r = await postJSON<{ result: CompareResult; source: string }>("/api/ai/compare", { resumeId: cmp.resumeId, applicationId: cmp.appId, mode });
      setCmp((c) => ({ ...c, busy: false, result: r.result, source: r.source }));
    } catch (e) {
      setCmp((c) => ({ ...c, busy: false, error: errMsg(e) }));
    }
  };

  return (
    <>
      <PageHeader
        title="Resumes"
        sub="Stored privately — only you can access them"
        actions={
          <>
            <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx,.txt,.md" className="hidden" onChange={(e) => upload(e.target.files)} data-testid="resume-input" />
            <button className="btn btn-primary" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : "⬆ Upload resumes"}</button>
          </>
        }
      />
      <ErrorNote msg={error} />

      {resumes.length === 0 ? (
        <Empty title="No resumes uploaded">Upload one or more versions (PDF recommended — AI can read PDFs directly).</Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {resumes.map((r) => {
            const used = applications.filter((a) => a.resume_id === r.id);
            return (
              <div key={r.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">📄 {r.name}</p>
                    <p className="text-xs muted">Uploaded {fmtDate(r.created_at)} · {r.size_bytes ? `${Math.round(r.size_bytes / 1024)} KB` : ""} · {r.resume_text ? "text added ✓" : "no text"}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button className="btn btn-ghost text-xs" onClick={() => open(r, false)}>Preview</button>
                    <button className="btn btn-ghost text-xs" onClick={() => open(r, true)}>Download</button>
                    <button className="btn btn-ghost text-xs text-red-600" onClick={() => remove(r)}>Delete</button>
                  </div>
                </div>
                <div className="mt-3 text-sm">
                  <p className="text-xs font-medium muted">Used for {used.length} application{used.length === 1 ? "" : "s"}</p>
                  <ul className="mt-1 space-y-0.5">
                    {used.map((a) => (
                      <li key={a.id} className="flex items-center justify-between">
                        <Link href={`/applications/${a.id}`} className="hover:underline">{a.company} — {a.job_title}</Link>
                        <span className={a.resume_shared ? "text-xs text-green-600" : "text-xs muted"}>{a.resume_shared ? "✓ shared" : "not shared"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button className="btn mt-3 text-xs" onClick={() => { setTextEdit(r); setText(r.resume_text ?? ""); }}>
                  {r.resume_text ? "Edit resume text" : "Add resume text (for skill-gap analysis)"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <section className="card mt-6 p-5">
        <h2 className="mb-1 text-sm font-semibold">Compare resume with a job description</h2>
        <p className="mb-3 text-xs muted">AI mode reads the PDF directly; manual mode does keyword matching on the resume text.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Resume">
            <select className="input" value={cmp.resumeId} onChange={(e) => setCmp({ ...cmp, resumeId: e.target.value })}>
              <option value="">Select…</option>
              {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
          <Field label="Application">
            <select className="input" value={cmp.appId} onChange={(e) => setCmp({ ...cmp, appId: e.target.value })}>
              <option value="">Select…</option>
              {applications.map((a) => <option key={a.id} value={a.id}>{a.company} — {a.job_title}</option>)}
            </select>
          </Field>
        </div>
        <div className="mt-3 flex gap-2">
          <button className="btn btn-primary" disabled={!cmp.resumeId || !cmp.appId || cmp.busy || !ai?.configured} onClick={() => compare("ai")}>✦ Compare with AI</button>
          <button className="btn" disabled={!cmp.resumeId || !cmp.appId || cmp.busy} onClick={() => compare("manual")}>Keyword match</button>
        </div>
        {cmp.busy && <div className="mt-3"><Spinner label="Comparing…" /></div>}
        {cmp.error && <div className="mt-3"><ErrorNote msg={cmp.error} /></div>}
        {cmp.result && (
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <span className="text-3xl font-semibold tabular-nums">{Math.round(cmp.result.matchScore)}%</span>
              <span className="muted">match · {cmp.source === "ai" ? "✦ AI analysis" : "keyword analysis"}</span>
            </div>
            <p>{cmp.result.summary}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><p className="mb-1 text-xs font-semibold text-green-700 dark:text-green-400">Matched</p><div className="flex flex-wrap gap-1">{cmp.result.matchedSkills.map((s) => <span key={s} className="badge bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">{s}</span>)}</div></div>
              <div><p className="mb-1 text-xs font-semibold text-red-700 dark:text-red-400">Missing</p><div className="flex flex-wrap gap-1">{cmp.result.missingSkills.map((s) => <span key={s} className="badge bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">{s}</span>)}</div></div>
            </div>
            {cmp.result.suggestions.length > 0 && (
              <div><p className="mb-1 text-xs font-semibold">Suggestions</p><ul className="list-disc space-y-1 pl-5">{cmp.result.suggestions.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
            )}
          </div>
        )}
      </section>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.name ?? ""} wide>
        {preview && (preview.pdf
          ? <iframe src={preview.url} className="h-[70vh] w-full rounded-lg border border-zinc-200 dark:border-zinc-800" title={preview.name} />
          : <p className="text-sm">In-browser preview is only available for PDFs. <a className="text-violet-600 hover:underline" href={preview.url} target="_blank" rel="noreferrer">Open file</a></p>)}
      </Modal>
      <Modal open={!!textEdit} onClose={() => setTextEdit(null)} title="Resume text" wide>
        <p className="mb-2 text-xs muted">Paste your resume text or a list of your skills. Used for skill-gap detection in manual mode and resume comparison.</p>
        <textarea className="input min-h-72" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="mt-3 flex justify-end gap-2"><button className="btn" onClick={() => setTextEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={saveText}>Save</button></div>
      </Modal>
    </>
  );
}
