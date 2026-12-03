import type { Application, Interview } from "./types";
import { fmtDate, fmtDateTime, isAssessmentRound } from "./utils";

export const EMAIL_PURPOSES = [
  { key: "status", label: "Ask for a status update" },
  { key: "schedule", label: "Request to schedule interview" },
  { key: "thankyou", label: "Thank you after interview" },
  { key: "assessment", label: "Check next steps after assessment" },
  { key: "reschedule", label: "Request to reschedule" },
  { key: "offer", label: "Respond to offer" },
] as const;

export type EmailPurpose = (typeof EMAIL_PURPOSES)[number]["key"];

export function purposeLabel(key: string) {
  return EMAIL_PURPOSES.find((p) => p.key === key)?.label ?? key;
}

interface Ctx {
  app: Application;
  interviews: Interview[];
  name: string;
  now?: Date;
}

/** Static (no-AI) email templates, filled from the application and its interview rounds. */
export function buildTemplate(purpose: string, { app, interviews, name, now = new Date() }: Ctx): string {
  const hi = `Hi ${app.recruiter_name?.trim() || "there"},`;
  const role = `the ${app.job_title} role at ${app.company}`;
  const sign = `Best regards,\n${name}`;
  const dated = interviews.filter((i) => i.scheduled_at).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
  const past = dated.filter((i) => new Date(i.scheduled_at!) <= now && i.status !== "Cancelled");
  const lastPast = past.at(-1);
  const lastAssessment = [...dated].reverse().find((i) => isAssessmentRound(i.round));
  const upcoming = dated.find((i) => new Date(i.scheduled_at!) > now && (i.status === "Scheduled" || i.status === "Rescheduled"));

  switch (purpose as EmailPurpose) {
    case "schedule": {
      const round = upcoming?.round ?? (app.status && app.status !== "Applied" ? app.status : "next interview round");
      return [
        `Subject: Scheduling the ${round} – ${app.job_title}`,
        "",
        hi,
        "",
        `Thank you for moving my application forward for ${role}. I'm looking forward to the ${round}.`,
        "",
        "I'm available at the following times (please feel free to suggest others if these don't work):",
        "• [Day, date] – [time range, time zone]",
        "• [Day, date] – [time range, time zone]",
        "• [Day, date] – [time range, time zone]",
        "",
        "Please share the meeting details and anything I should prepare in advance.",
        "",
        sign,
      ].join("\n");
    }
    case "thankyou": {
      const r = lastPast;
      const what = r ? `the ${r.round}${r.scheduled_at ? ` on ${fmtDate(r.scheduled_at)}` : ""}` : "my recent interview";
      const who = r?.interviewer ? ` with ${r.interviewer}` : "";
      return [
        `Subject: Thank you – ${r?.round ?? "interview"} for ${app.job_title}`,
        "",
        hi,
        "",
        `Thank you for the opportunity to attend ${what}${who} for ${role}. I enjoyed the conversation and learning more about the team and its priorities.`,
        "",
        `The discussion reinforced my interest in the role, and I'm confident my experience would let me contribute quickly. Please pass on my thanks to everyone involved.`,
        "",
        "I look forward to hearing about the next steps.",
        "",
        sign,
      ].join("\n");
    }
    case "assessment": {
      const a = lastAssessment;
      const what = a ? `the ${a.round}${a.scheduled_at ? ` (submitted/completed on ${fmtDate(a.scheduled_at)})` : ""}` : "the assessment";
      return [
        `Subject: Next steps after assessment – ${app.job_title}`,
        "",
        hi,
        "",
        `I hope you're doing well. I wanted to check in regarding ${what} for ${role}.`,
        "",
        "Could you let me know whether there's any feedback yet, and what the next steps and expected timeline look like?",
        "",
        "I'm happy to clarify anything about my submission. Thank you for your time.",
        "",
        sign,
      ].join("\n");
    }
    case "reschedule": {
      const u = upcoming;
      const what = u ? `the ${u.round} scheduled for ${fmtDateTime(u.scheduled_at)}` : "my upcoming interview";
      return [
        `Subject: Request to reschedule ${u?.round ?? "interview"} – ${app.job_title}`,
        "",
        hi,
        "",
        `Thank you for arranging ${what} for ${role}. Unfortunately, due to [reason], I'm unable to attend at that time, and I apologise for any inconvenience.`,
        "",
        "Would it be possible to move it to one of these slots?",
        "• [Day, date] – [time range, time zone]",
        "• [Day, date] – [time range, time zone]",
        "",
        "I remain very interested in the role and am happy to work around the interviewer's availability.",
        "",
        sign,
      ].join("\n");
    }
    case "offer":
      return [
        `Subject: Offer for ${app.job_title} – thank you`,
        "",
        hi,
        "",
        `Thank you very much for the offer for ${role}. I'm genuinely excited about the opportunity and grateful to you and the team.`,
        "",
        "To make a well-considered decision, could I have until [date] to review the details? I'd also appreciate a copy of the written offer, including compensation, benefits and the proposed joining date.",
        "",
        "Please let me know if there's anything you need from me in the meantime.",
        "",
        sign,
      ].join("\n");
    case "status":
    default: {
      const since = lastPast
        ? ` following my ${lastPast.round} on ${fmtDate(lastPast.scheduled_at)}`
        : app.applied_date ? `, which I submitted on ${fmtDate(app.applied_date)}` : "";
      return [
        `Subject: Following up – ${app.job_title} application`,
        "",
        hi,
        "",
        `I hope you're doing well. I wanted to follow up on my application for ${role}${since}. I'm very interested in the opportunity and would appreciate any update on the next steps or timeline.`,
        "",
        "Please let me know if you need any additional information from my side.",
        "",
        sign,
      ].join("\n");
    }
  }
}
