import { expect, test } from "@playwright/test";
import { buildTemplate, EMAIL_PURPOSES } from "../lib/email-templates";
import type { Application, Interview } from "../lib/types";

const now = new Date("2030-03-10T12:00:00Z");
const app = {
  id: "a1", company: "ABC Technologies", job_title: "Senior SDET", recruiter_name: "Priya",
  status: "Technical Round 1", applied_date: "2030-02-20",
} as Application;
const iv = (round: string, at: string, status = "Completed", interviewer: string | null = null) =>
  ({ id: round, application_id: "a1", round, scheduled_at: at, status, interviewer } as Interview);
const interviews = [
  iv("Assessment", "2030-03-01T09:00:00Z"),
  iv("Technical Round 1", "2030-03-08T10:00:00Z", "Completed", "Rahul"),
  iv("Technical Round 2", "2030-03-15T10:00:00Z", "Scheduled"),
];
const make = (p: string) => buildTemplate(p, { app, interviews, name: "Mayuri", now });

test("every purpose produces a distinct email from the candidate", () => {
  const texts = EMAIL_PURPOSES.map((p) => make(p.key));
  expect(new Set(texts).size).toBe(EMAIL_PURPOSES.length);
  for (const t of texts) {
    expect(t).toMatch(/^Subject: /);
    expect(t).toContain("Hi Priya,");
    expect(t).toContain("Senior SDET");
    expect(t).toMatch(/Best regards,\nMayuri$/);
  }
});

test("templates use the right interview round", () => {
  expect(make("schedule")).toContain("Technical Round 2");
  expect(make("thankyou")).toContain("Technical Round 1");
  expect(make("thankyou")).toContain("with Rahul");
  expect(make("assessment")).toContain("the Assessment");
  expect(make("reschedule")).toMatch(/Technical Round 2 scheduled for/);
  expect(make("offer")).toContain("Thank you very much for the offer");
});

test("templates work without interviews or recruiter name", () => {
  const t = buildTemplate("reschedule", { app: { ...app, recruiter_name: null }, interviews: [], name: "[Your Name]", now });
  expect(t).toContain("Hi there,");
  expect(t).toContain("my upcoming interview");
});
