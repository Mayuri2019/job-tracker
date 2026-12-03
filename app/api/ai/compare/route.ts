import { NextResponse } from "next/server";
import { z } from "zod";
import { aiConfigured, aiReadsPdf, generateStructured, resumeBlock } from "@/lib/ai";
import { KNOWLEDGE } from "@/lib/prep/knowledge";
import { jsonError, loadApplication, loadResume, requireUser } from "@/lib/server-helpers";

export const maxDuration = 300;

const CompareSchema = z.object({
  matchScore: z.number(),
  summary: z.string(),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  suggestions: z.array(z.string()),
});

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth) return jsonError("Please sign in again.", 401);
  const { supabase } = auth;
  let body: { applicationId?: string; resumeId?: string; mode?: "ai" | "manual" };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid request body.");
  }
  if (!body.applicationId || !body.resumeId) return jsonError("Select both a resume and an application.");

  try {
    const app = await loadApplication(supabase, body.applicationId);
    const r = await loadResume(supabase, body.resumeId);
    if (!r) return jsonError("Resume not found.", 404);
    const jd = `${app.job_title}\n${app.job_description ?? ""}`;

    if (body.mode === "ai" && aiConfigured()) {
      const blocks: Parameters<typeof generateStructured>[0]["content"] = [];
      const b = r.bytes ? resumeBlock(r.bytes, r.resume.mime_type, r.resume.name) : null;
      // PDFs only help models that can read them; pasted text is preferred over a duplicate .txt file.
      if (b && (b.type === "text" ? !r.resume.resume_text : aiReadsPdf())) blocks.push(b);
      if (r.resume.resume_text) blocks.push({ type: "text", text: `Resume text:\n${r.resume.resume_text}` });
      if (!blocks.length) {
        return jsonError(
          b?.type === "pdf"
            ? "The current AI model can't read PDF files. On the Resumes page, click \"Add resume text\" and paste your resume text, then compare again."
            : "This resume can't be read (only PDF/TXT supported). Paste its text on the Resumes page.",
        );
      }
      blocks.push({
        type: "text",
        text: `Compare the resume above with this job.\nCompany: ${app.company}\nRole: ${app.job_title}\nJob description:\n${app.job_description || "(none — use role title)"}\n\nmatchScore is 0-100. suggestions are concrete resume edits that are truthful to the candidate's experience.`,
      });
      const result = await generateStructured({
        system: "You are a precise technical recruiter and resume reviewer. Be honest and specific; do not invent experience.",
        content: blocks,
        schema: CompareSchema,
        maxTokens: 4000,
      });
      return NextResponse.json({ result, source: "ai" });
    }

    // Keyword fallback
    const resumeText = r.resume.resume_text ?? (r.bytes && /text|md/.test(r.resume.mime_type ?? "") ? new TextDecoder().decode(r.bytes) : "");
    if (!resumeText) {
      return jsonError("Manual comparison needs resume text. Paste your resume text on the Resumes page, or configure AI.");
    }
    const required = KNOWLEDGE.filter((k) => k.match.test(jd));
    const matched = required.filter((k) => k.match.test(resumeText)).map((k) => k.skill);
    const missing = required.filter((k) => !k.match.test(resumeText)).map((k) => k.skill);
    const score = required.length ? Math.round((matched.length / required.length) * 100) : 0;
    return NextResponse.json({
      source: "manual",
      result: {
        matchScore: score,
        summary: required.length
          ? `Keyword match: ${matched.length} of ${required.length} recognised skills from the JD appear in your resume text.`
          : "No recognised skills found in the job description. Configure AI for a full comparison.",
        matchedSkills: matched,
        missingSkills: missing,
        suggestions: missing.map((s) => `If you have ${s} experience, mention it explicitly with a concrete project and outcome.`),
      },
    });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Comparison failed.", 500);
  }
}
