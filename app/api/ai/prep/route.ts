import { NextResponse } from "next/server";
import { aiConfigured, aiReadsPdf, generateStructured, resumeBlock } from "@/lib/ai";
import { generateManualPrep } from "@/lib/prep/manual";
import { PrepContentSchema, type PrepContent } from "@/lib/prep/schema";
import { jsonError, loadApplication, loadResume, requireUser } from "@/lib/server-helpers";
import type { Interview } from "@/lib/types";
import { addDays, daysBetween, todayISO } from "@/lib/utils";

export const maxDuration = 300;

const SYSTEM = `You are an expert interview coach and senior hiring manager. You build personalised, practical interview preparation plans.
Rules:
- Tailor everything to the specific job description, the candidate's resume/experience and the specific interview round. Never produce generic filler.
- Priorities: High = very likely to be assessed in this round and/or a gap; Medium = likely; Low = nice to have.
- Mark isSkillGap=true only when the JD requires something the resume does not show.
- Questions you write are AI-generated practice questions. Do not claim they were asked at this company.
- companyResearch: only include facts you are confident about. Set sourceUrl to a real, stable URL (company website, careers or engineering blog) when you know one, otherwise null. Never invent URLs.
- resources: well-known, stable documentation or learning URLs only.
- coding: include 2-4 exercises with complete, correct solutions when the round is technical/assessment; otherwise an empty array.
- checklist: one entry per day from today until the interview day (max 7), with concrete tasks.
- estimatedHours: realistic total preparation time.`;

export async function POST(req: Request) {
  const auth = await requireUser();
  if (!auth) return jsonError("Please sign in again.", 401);
  const { supabase, user } = auth;

  let body: { applicationId?: string; round?: string; interviewId?: string | null; mode?: "ai" | "manual" };
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid request body.");
  }
  if (!body.applicationId || !body.round) return jsonError("applicationId and round are required.");

  try {
    const app = await loadApplication(supabase, body.applicationId);
    const resume = await loadResume(supabase, app.resume_id);

    const { data: ivData } = await supabase.from("interviews").select("*").eq("application_id", app.id);
    const interviews = (ivData ?? []) as Interview[];
    const target = interviews.find((i) => i.id === body.interviewId) ??
      interviews.find((i) => i.round === body.round && i.scheduled_at);
    const interviewDate = target?.scheduled_at ? todayISO(new Date(target.scheduled_at)) : null;
    const verifiedQuestions = interviews.flatMap((i) => (i.questions ?? "").split("\n").map((q) => q.trim()).filter(Boolean));

    let content: PrepContent;
    let source: "ai" | "manual" = "manual";

    if (body.mode === "ai") {
      if (!aiConfigured()) return jsonError("AI is not configured (add OPENAI_API_KEY or ANTHROPIC_API_KEY). Use manual mode.", 400);
      const blocks: Parameters<typeof generateStructured>[0]["content"] = [];
      let resumeReadable = Boolean(resume?.resume.resume_text);
      if (resume?.bytes) {
        const b = resumeBlock(resume.bytes, resume.resume.mime_type, resume.resume.name);
        if (b && (b.type === "text" ? !resume.resume.resume_text : aiReadsPdf())) {
          blocks.push(b);
          resumeReadable = true;
        }
      }
      blocks.push({
        type: "text",
        text: [
          `Today: ${todayISO()}`,
          `Company: ${app.company}`,
          `Role: ${app.job_title}`,
          `Location: ${app.location ?? "n/a"} (${app.work_mode ?? "n/a"})`,
          `Upcoming interview round: ${body.round}`,
          `Interview date: ${interviewDate ?? "not scheduled yet (assume 3 days)"}`,
          target?.instructions ? `Interview instructions from recruiter: ${target.instructions}` : "",
          `Job description:\n${app.job_description || "(not provided — infer from role title)"}`,
          resume?.resume.resume_text ? `Candidate resume text / skills:\n${resume.resume.resume_text}` : "",
          !resume ? "No resume attached — infer experience level from the role and flag likely gaps." : "",
          resume && !resumeReadable
            ? "A resume is attached but its content is not available. Do NOT mark any topic as a skill gap and leave skillGaps empty."
            : "",
          verifiedQuestions.length
            ? `Questions the candidate was actually asked in earlier rounds (avoid duplicating, build on them):\n- ${verifiedQuestions.join("\n- ")}`
            : "",
          "Create the preparation plan.",
        ].filter(Boolean).join("\n\n"),
      });
      content = await generateStructured({ system: SYSTEM, content: blocks, schema: PrepContentSchema });
      source = "ai";
    } else {
      content = generateManualPrep({
        company: app.company,
        jobTitle: app.job_title,
        jobDescription: app.job_description ?? "",
        round: body.round,
        resumeText: resume?.resume.resume_text ?? "",
        interviewDate,
        verifiedQuestions,
      });
    }

    const { data: plan, error: planErr } = await supabase
      .from("prep_plans")
      .insert({ user_id: user.id, application_id: app.id, round: body.round, source, content })
      .select()
      .single();
    if (planErr) throw planErr;

    // Spread topic due dates across the days until the interview.
    const today = todayISO();
    const days = interviewDate ? Math.max(1, daysBetween(today, interviewDate)) : 3;
    const topics = content.topics.map((t, i) => ({
      user_id: user.id,
      plan_id: plan.id,
      application_id: app.id,
      title: t.title,
      priority: t.priority,
      position: i,
      due_date: addDays(today, Math.min(days - 1, Math.floor((i * days) / Math.max(1, content.topics.length)))),
    }));
    if (topics.length) {
      const { error: tErr } = await supabase.from("prep_topics").insert(topics);
      if (tErr) throw tErr;
    }
    return NextResponse.json({ plan });
  } catch (e) {
    const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String(e.message) : "Failed to create plan.";
    return jsonError(msg, 500);
  }
}
