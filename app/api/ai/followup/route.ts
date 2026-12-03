import { NextResponse } from "next/server";
import { aiConfigured, generateText } from "@/lib/ai";
import { buildTemplate, purposeLabel } from "@/lib/email-templates";
import { jsonError, loadApplication, requireUser } from "@/lib/server-helpers";
import type { Interview } from "@/lib/types";
import { fmtDate } from "@/lib/utils";

export const maxDuration = 120;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth) return jsonError("Please sign in again.", 401);
  const { supabase, user } = auth;
  let body: { applicationId?: string; purpose?: string; mode?: "ai" | "manual" };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid request body.");
  }
  if (!body.applicationId) return jsonError("applicationId is required.");
  const purpose = body.purpose || "status";

  try {
    const app = await loadApplication(supabase, body.applicationId);
    const { data } = await supabase.from("interviews").select("*").eq("application_id", app.id).order("scheduled_at");
    const interviews = (data ?? []) as Interview[];
    const last = interviews.filter((i) => i.scheduled_at).at(-1);
    const name = user.user_metadata?.full_name || "[Your Name]";

    if (body.mode === "ai" && aiConfigured()) {
      const text = await generateText(
        "You ghost-write emails FROM a job candidate TO a recruiter. Write in the first person as the candidate (\"I\"), addressed to the recruiter by name. Concise, warm and professional. Output only the email: a 'Subject:' line, a blank line, then the body, ending with the candidate's sign-off. Under 150 words. No placeholders except [Your Name] if the candidate's name is unknown.",
        [{
          type: "text",
          text: `Purpose: ${purposeLabel(purpose)}\nCandidate name: ${name}\nRecruiter: ${app.recruiter_name ?? "unknown"}\nCompany: ${app.company}\nRole: ${app.job_title}\nCurrent stage: ${app.status}\nApplied: ${app.applied_date ?? "unknown"}\n${last ? `Last round: ${last.round} on ${fmtDate(last.scheduled_at)} (status: ${last.status})` : ""}\nNotes: ${app.notes ?? ""}`,
        }],
      );
      return NextResponse.json({ text, source: "ai" });
    }

    const text = buildTemplate(purpose, { app, interviews, name });
    return NextResponse.json({ text, source: "manual" });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Failed to draft message.", 500);
  }
}
