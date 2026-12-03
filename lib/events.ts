import { CLOSED_STAGES } from "./constants";
import type { Application, Interview, PrepTopic } from "./types";
import { daysBetween, isAssessmentRound, todayISO } from "./utils";

export type EventKind = "interview" | "assessment" | "followup" | "prep";

export interface TrackerEvent {
  id: string;
  kind: EventKind;
  date: string; // YYYY-MM-DD (local)
  datetime: string | null; // full ISO for timed events
  title: string;
  applicationId: string;
  overdue: boolean;
  done: boolean;
  url?: string | null;
}

export const KIND_LABEL: Record<EventKind, string> = {
  interview: "Interview",
  assessment: "Assessment",
  followup: "Follow-up",
  prep: "Prep task",
};

export const KIND_CLS: Record<EventKind, string> = {
  interview: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  assessment: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  followup: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200",
  prep: "bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-950 dark:text-fuchsia-200",
};

export function buildEvents(apps: Application[], interviews: Interview[], topics: PrepTopic[]): TrackerEvent[] {
  const today = todayISO();
  const byId = new Map(apps.map((a) => [a.id, a]));
  const out: TrackerEvent[] = [];

  for (const i of interviews) {
    if (!i.scheduled_at || i.status === "Cancelled") continue;
    const app = byId.get(i.application_id);
    if (!app) continue;
    const date = todayISO(new Date(i.scheduled_at));
    const done = i.status !== "Scheduled" && i.status !== "Rescheduled";
    out.push({
      id: `iv-${i.id}`,
      kind: isAssessmentRound(i.round) ? "assessment" : "interview",
      date,
      datetime: i.scheduled_at,
      title: `${i.round} — ${app.company}`,
      applicationId: app.id,
      overdue: !done && new Date(i.scheduled_at).getTime() < Date.now(),
      done,
      url: i.meeting_link,
    });
  }
  for (const a of apps) {
    if (!a.follow_up_date || CLOSED_STAGES.includes(a.status)) continue;
    out.push({
      id: `fu-${a.id}`,
      kind: "followup",
      date: a.follow_up_date,
      datetime: null,
      title: `Follow up — ${a.company}`,
      applicationId: a.id,
      overdue: a.follow_up_date < today,
      done: false,
    });
  }
  for (const t of topics) {
    if (!t.due_date) continue;
    const app = byId.get(t.application_id);
    if (!app) continue;
    const done = t.status === "Completed";
    out.push({
      id: `pt-${t.id}`,
      kind: "prep",
      date: t.due_date,
      datetime: null,
      title: `${t.title} (${app.company})`,
      applicationId: app.id,
      overdue: !done && t.due_date < today,
      done,
    });
  }
  return out.sort((a, b) => (a.datetime ?? a.date).localeCompare(b.datetime ?? b.date));
}

/** In-app reminders: overdue items + anything due in the next 2 days. */
export function buildReminders(events: TrackerEvent[]) {
  const today = todayISO();
  return events.filter((e) => !e.done && (e.overdue || (daysBetween(today, e.date) >= 0 && daysBetween(today, e.date) <= 2)));
}
