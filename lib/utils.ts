import type { Application, Interview, Resume } from "./types";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** Local date as YYYY-MM-DD. */
export function todayISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return todayISO(new Date(y, m - 1, d + n));
}

export function daysBetween(fromISO: string, toISO: string) {
  const [a, b] = [fromISO, toISO].map((s) => {
    const [y, m, d] = s.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86400000);
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

/** Convert a timestamptz to the value an <input type="datetime-local"> expects. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isAssessmentRound(round: string) {
  return /assess|test|assignment|take[- ]?home|hackerrank|codility/i.test(round);
}

// ───────────── CSV ─────────────
function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function applicationsToCSV(apps: Application[], resumes: Resume[], interviews: Interview[]) {
  const header = [
    "Company", "Job Title", "Status", "Applied Date", "Location", "Work Mode", "Expected Salary",
    "Recruiter", "Recruiter Email", "Recruiter Phone", "Resume", "Resume Shared", "Follow-up Date",
    "Interview Rounds", "Job URL", "Notes",
  ];
  const rows = apps.map((a) => [
    a.company, a.job_title, a.status, a.applied_date, a.location, a.work_mode, a.expected_salary,
    a.recruiter_name, a.recruiter_email, a.recruiter_phone,
    resumes.find((r) => r.id === a.resume_id)?.name ?? "", a.resume_shared ? "Yes" : "No",
    a.follow_up_date,
    interviews.filter((i) => i.application_id === a.id).map((i) => `${i.round} (${i.status})`).join("; "),
    a.job_url, a.notes,
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

// ───────────── iCalendar ─────────────
export interface CalEvent {
  uid: string;
  title: string;
  start: string; // ISO datetime or YYYY-MM-DD
  allDay: boolean;
  description?: string;
  url?: string | null;
}

function icsEscape(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

function icsUTC(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildICS(events: CalEvent[]) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//JobTracker//EN", "CALSCALE:GREGORIAN"];
  const stamp = icsUTC(new Date());
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@jobtracker`, `DTSTAMP:${stamp}`);
    if (e.allDay) {
      const d = e.start.slice(0, 10).replace(/-/g, "");
      const next = addDays(e.start.slice(0, 10), 1).replace(/-/g, "");
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`);
    } else {
      const s = new Date(e.start);
      lines.push(`DTSTART:${icsUTC(s)}`, `DTEND:${icsUTC(new Date(s.getTime() + 60 * 60000))}`);
      lines.push("BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(e.title)}`, "END:VALARM");
    }
    lines.push(`SUMMARY:${icsEscape(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Turn Supabase / fetch errors into a readable message. */
export function errMsg(e: unknown): string {
  if (!e) return "Unknown error";
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Unexpected error";
}
