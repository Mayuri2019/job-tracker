"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LineChart, Sparkline } from "@/components/charts";
import { useData } from "@/components/data-provider";
import { Icon } from "@/components/icons";
import { planProgress } from "@/components/prep-plan";
import { Empty, ProgressBar, StageBadge } from "@/components/ui";
import { CLOSED_STAGES, colorFor, OFFER_STAGES } from "@/lib/constants";
import { buildEvents, KIND_CLS, KIND_LABEL } from "@/lib/events";
import { cn, fmtDate, fmtDateTime, isAssessmentRound, todayISO } from "@/lib/utils";

const DAY = 86400000;

/** Counts of ISO dates falling into consecutive buckets ending now. */
function bucket(dates: string[], now: number, n: number, mode: "week" | "month") {
  const out = Array(n).fill(0) as number[];
  const labels: string[] = [];
  const end = new Date(now);
  for (let i = 0; i < n; i++) {
    if (mode === "week") {
      const start = new Date(now - (n - i) * 7 * DAY);
      labels.push(start.toLocaleDateString(undefined, { day: "numeric", month: "short" }));
    } else {
      const d = new Date(end.getFullYear(), end.getMonth() - (n - 1 - i), 1);
      labels.push(d.toLocaleDateString(undefined, { month: "short" }));
    }
  }
  for (const iso of dates) {
    const t = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime();
    if (mode === "week") {
      const idx = n - 1 - Math.floor((now - t) / (7 * DAY));
      if (idx >= 0 && idx < n && t <= now) out[idx]++;
    } else {
      const d = new Date(t);
      const idx = n - 1 - ((end.getFullYear() - d.getFullYear()) * 12 + end.getMonth() - d.getMonth());
      if (idx >= 0 && idx < n) out[idx]++;
    }
  }
  return { labels, data: out };
}

function Delta({ value, label }: { value: number; label: string }) {
  return (
    <span className="mt-2 inline-flex items-center gap-1.5 text-xs muted">
      <span className="inline-flex items-center gap-0.5 rounded-md bg-green-500/15 px-1.5 py-0.5 font-medium text-green-500">
        <Icon name="trendUp" className="h-3 w-3" /> +{value}
      </span>
      {label}
    </span>
  );
}

function MiniStat({ label, value, href, tone }: { label: string; value: number; href?: string; tone?: string }) {
  const body = (
    <div className="card h-full p-4 transition hover:border-violet-500/40">
      <p className="text-xs font-medium muted">{label}</p>
      <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", tone)}>{value}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const initials = (s: string) => s.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export default function Dashboard() {
  const { applications, interviews, topics, plans, stages, user } = useData();
  const [now] = useState(() => Date.now());
  const today = todayISO(new Date(now));
  const [range, setRange] = useState<"week" | "month">("week");
  const [panel, setPanel] = useState<"interviews" | "followups">("interviews");
  const [distBy, setDistBy] = useState<"status" | "mode">("status");

  const s = useMemo(() => {
    const active = applications.filter((a) => !CLOSED_STAGES.includes(a.status) && a.status !== "On Hold");
    const upcoming = interviews
      .filter((i) => i.scheduled_at && new Date(i.scheduled_at).getTime() >= now && i.status === "Scheduled")
      .sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
    const pendingAssess = interviews.filter((i) => isAssessmentRound(i.round) && i.status === "Scheduled");
    const awaiting = new Set(interviews.filter((i) => i.status === "Awaiting Feedback" || i.status === "Completed").map((i) => i.application_id));
    const awaitingApps = active.filter((a) => awaiting.has(a.id) && !interviews.some((i) => i.application_id === a.id && i.status === "Scheduled"));
    const offers = applications.filter((a) => OFFER_STAGES.includes(a.status));
    const rejected = applications.filter((a) => a.status === "Rejected");
    const overdueFU = applications.filter((a) => a.follow_up_date && a.follow_up_date < today && !CLOSED_STAGES.includes(a.status));
    const followUps = applications
      .filter((a) => a.follow_up_date && !CLOSED_STAGES.includes(a.status))
      .sort((a, b) => a.follow_up_date!.localeCompare(b.follow_up_date!));
    const done = topics.filter((t) => t.status === "Completed").length;
    const prep = planProgress(topics);
    const appDates = applications.map((a) => a.applied_date ?? a.created_at);
    const addedThisWeek = appDates.filter((d) => now - new Date(d).getTime() <= 7 * DAY).length;
    const ivDates = interviews.filter((i) => i.scheduled_at).map((i) => i.scheduled_at!);
    const ivNextWeek = upcoming.filter((i) => new Date(i.scheduled_at!).getTime() - now <= 7 * DAY).length;
    return { active, upcoming, pendingAssess, awaitingApps, offers, rejected, overdueFU, followUps, prep, done, appDates, addedThisWeek, ivDates, ivNextWeek };
  }, [applications, interviews, topics, today, now]);

  const appsSpark = useMemo(() => {
    const b = bucket(s.appDates, now, 8, "week").data;
    return b.map((_, i) => b.slice(0, i + 1).reduce((x, y) => x + y, 0)); // cumulative
  }, [s.appDates, now]);
  const ivSpark = useMemo(() => bucket(s.ivDates, now + 28 * DAY, 8, "week").data, [s.ivDates, now]);
  const chart = useMemo(() => bucket(s.appDates, now, 12, range), [s.appDates, now, range]);

  const dist = useMemo(() => {
    if (distBy === "status") return stages.map((st) => ({ key: st.id, name: st.name, color: colorFor(st.color).bar, count: applications.filter((a) => a.status === st.name).length }));
    const modes: [string, string][] = [["Remote", "bg-violet-500"], ["Hybrid", "bg-fuchsia-500"], ["On-site", "bg-amber-500"], ["Not set", "bg-zinc-500"]];
    return modes.map(([m, c]) => ({ key: m, name: m, color: c, count: applications.filter((a) => (a.work_mode ?? "Not set") === m).length }));
  }, [distBy, stages, applications]);
  const maxCount = Math.max(1, ...dist.map((d) => d.count));
  const events = useMemo(() => buildEvents(applications, interviews, topics).filter((e) => !e.done && e.date >= today).slice(0, 6), [applications, interviews, topics, today]);

  const name = (user?.email ?? "").split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const appById = (id: string) => applications.find((a) => a.id === id);
  const prepFor = (appId: string) => planProgress(topics.filter((t) => t.application_id === appId));

  const hero = (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">Welcome back{name ? `, ${name}` : ""}</h1>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-zinc-700 shadow-sm">
          <Icon name="calendar" />
          {new Date(now).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
        </span>
        <Link href="/applications/new" className="btn btn-dark"><Icon name="plus" /> Add application</Link>
      </div>
    </div>
  );

  if (!applications.length) {
    return (
      <div className="relative">
        <div className="hero-gradient rounded-3xl p-6 pb-10">{hero}</div>
        <div className="-mt-6 px-4">
          <Empty title="No applications yet">
            <p>Add your first job application to start tracking.</p>
            <Link href="/applications/new" className="btn btn-primary mt-3"><Icon name="plus" /> Add application</Link>
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* ── Hero: gradient banner with overlapping dark cards ── */}
      <div className="relative">
        <div className="hero-gradient absolute inset-x-0 top-0 h-[340px] rounded-3xl" aria-hidden />
        <div className="relative p-4 sm:p-6">
          {hero}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
              <Link href="/applications" className="card block p-5 transition hover:border-violet-500/40">
                <p className="text-sm font-medium">Total Applications</p>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-4xl font-semibold tabular-nums">{applications.length}</p>
                    <Delta value={s.addedThisWeek} label="this week" />
                  </div>
                  <Sparkline data={appsSpark} color="#8b5cf6" />
                </div>
              </Link>
              <Link href="/calendar" className="card block p-5 transition hover:border-violet-500/40">
                <p className="text-sm font-medium">Upcoming Interviews</p>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-4xl font-semibold tabular-nums">{s.upcoming.length}</p>
                    <Delta value={s.ivNextWeek} label="in next 7 days" />
                  </div>
                  <Sparkline data={ivSpark} color="#f97316" />
                </div>
              </Link>

              <section className="card p-5 sm:col-span-2">
                <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold">Applications Submitted</h2>
                    <p className="text-sm muted">Applications per {range === "week" ? "week (last 12 weeks)" : "month (last 12 months)"}</p>
                  </div>
                  <div className="seg">
                    <button data-active={range === "week"} onClick={() => setRange("week")}>Weekly</button>
                    <button data-active={range === "month"} onClick={() => setRange("month")}>Monthly</button>
                  </div>
                </div>
                <LineChart labels={chart.labels} data={chart.data} seriesLabel="Applications" />
              </section>
            </div>

            {/* Right panel, like "Recruitment" */}
            <section className="card flex flex-col p-5 lg:row-span-2">
              <h2 className="text-base font-semibold">Upcoming</h2>
              <p className="text-sm muted">Your next interviews and follow-ups</p>
              <div className="seg mt-4 grid grid-cols-2">
                <button data-active={panel === "interviews"} onClick={() => setPanel("interviews")}>Interviews</button>
                <button data-active={panel === "followups"} onClick={() => setPanel("followups")}>Follow-ups</button>
              </div>
              <div className="mt-4 flex max-h-[520px] flex-1 flex-col gap-3 overflow-y-auto pr-1">
                {panel === "interviews" && s.upcoming.length === 0 && <p className="py-6 text-center text-sm muted">No upcoming interviews.</p>}
                {panel === "interviews" && s.upcoming.slice(0, 6).map((iv) => {
                  const app = appById(iv.application_id);
                  if (!app) return null;
                  const prog = prepFor(app.id);
                  const hasPlan = plans.some((p) => p.application_id === app.id);
                  return (
                    <Link key={iv.id} href={`/applications/${app.id}`} className="surface-2 block rounded-2xl border p-4 transition hover:border-violet-500/40" style={{ borderColor: "var(--border)" }}>
                      <div className="flex items-center gap-3">
                        <span className="hero-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-zinc-900">{initials(app.company)}</span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{app.company}</p>
                          <p className="truncate text-xs muted">{app.job_title}</p>
                        </div>
                      </div>
                      <div className="my-3 border-t" style={{ borderColor: "var(--border)" }} />
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div><p className="muted">Round</p><p className="mt-0.5 font-medium">{iv.round}</p></div>
                        <div className="text-right"><p className="muted">Date</p><p className="mt-0.5 font-medium">{fmtDateTime(iv.scheduled_at)}</p></div>
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                        <span className="flex items-center gap-1.5 text-violet-500"><Icon name="sparkles" className="h-3.5 w-3.5" /> {hasPlan ? `Prep ${Math.round(prog)}%` : "No prep plan yet"}</span>
                        <span className={cn("rounded-md border px-1.5 py-0.5 font-medium", hasPlan && prog >= 70 ? "border-green-500/40 text-green-500" : "border-amber-500/40 text-amber-500")}>
                          {hasPlan && prog >= 70 ? "Ready" : "Prepare"}
                        </span>
                      </div>
                    </Link>
                  );
                })}
                {panel === "followups" && s.followUps.length === 0 && <p className="py-6 text-center text-sm muted">No follow-ups set.</p>}
                {panel === "followups" && s.followUps.slice(0, 6).map((a) => {
                  const overdue = a.follow_up_date! < today;
                  return (
                    <Link key={a.id} href={`/applications/${a.id}`} className="surface-2 block rounded-2xl border p-4 transition hover:border-violet-500/40" style={{ borderColor: "var(--border)" }}>
                      <div className="flex items-center gap-3">
                        <span className="hero-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-zinc-900">{initials(a.company)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{a.company}</p>
                          <p className="truncate text-xs muted">{a.recruiter_name ?? a.job_title}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs">
                        <StageBadge name={a.status} />
                        <span className={overdue ? "font-medium text-red-500" : "muted"}>{overdue ? "Overdue · " : ""}{fmtDate(a.follow_up_date)}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
              <Link href={panel === "interviews" ? "/calendar" : "/applications"} className="btn mt-4 w-full">See All</Link>
            </section>
          </div>
        </div>
      </div>

      {/* ── Secondary metrics ── */}
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MiniStat label="Active applications" value={s.active.length} href="/applications" />
        <MiniStat label="Pending assessments" value={s.pendingAssess.length} href="/calendar" tone="text-amber-500" />
        <MiniStat label="Awaiting feedback" value={s.awaitingApps.length} />
        <MiniStat label="Offers received" value={s.offers.length} tone="text-green-500" />
        <MiniStat label="Rejected" value={s.rejected.length} tone="text-red-500" />
        <MiniStat label="Overdue follow-ups" value={s.overdueFU.length} tone={s.overdueFU.length ? "text-red-500" : ""} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="card p-5">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h2 className="text-base font-semibold">Statistic</h2>
              <p className="text-sm muted">Application breakdown</p>
            </div>
          </div>
          <div className="seg mb-4 grid grid-cols-2">
            <button data-active={distBy === "status"} onClick={() => setDistBy("status")}>Status</button>
            <button data-active={distBy === "mode"} onClick={() => setDistBy("mode")}>Work mode</button>
          </div>
          <div className="space-y-2.5">
            {dist.filter((d) => d.count > 0).map((d) => (
              <Link key={d.key} href={distBy === "status" ? `/applications?status=${encodeURIComponent(d.name)}` : "/applications"} className="group flex items-center gap-3 text-sm">
                <span className="w-32 shrink-0 truncate muted group-hover:text-[var(--text)]">{d.name}</span>
                <div className="surface-2 h-2.5 flex-1 overflow-hidden rounded-full">
                  <div className={cn("h-full rounded-full", d.color)} style={{ width: `${(d.count / maxCount) * 100}%` }} />
                </div>
                <span className="w-6 text-right tabular-nums">{d.count}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h2 className="text-base font-semibold">Interview Prep</h2>
              <p className="text-sm muted">Overall preparation progress</p>
            </div>
            <Link href="/prep" className="btn px-2.5 text-xs">Open</Link>
          </div>
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--surface-2)" strokeWidth="3.5" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#prepGrad)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(s.prep / 100) * 97.4} 97.4`} />
                <defs>
                  <linearGradient id="prepGrad"><stop offset="0" stopColor="#f0c987" /><stop offset="0.5" stopColor="#e39bd0" /><stop offset="1" stopColor="#9b6cf2" /></linearGradient>
                </defs>
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums">{Math.round(s.prep)}%</span>
            </div>
            <div className="space-y-2 text-sm">
              <p><span className="font-semibold">{s.done}</span> <span className="muted">of {topics.length} topics completed</span></p>
              <p><span className="font-semibold">{topics.filter((t) => t.status === "In Progress").length}</span> <span className="muted">in progress</span></p>
              <p><span className="font-semibold text-red-500">{topics.filter((t) => t.priority === "High" && t.status !== "Completed").length}</span> <span className="muted">high-priority left</span></p>
            </div>
          </div>
          <ProgressBar value={s.prep} className="mt-4" />
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-start justify-between">
            <div>
              <h2 className="text-base font-semibold">Today&apos;s Schedule</h2>
              <p className="text-sm muted">Next interviews, deadlines & tasks</p>
            </div>
            <Link href="/calendar" className="btn px-2.5 text-xs">Calendar</Link>
          </div>
          {events.length === 0 && <p className="text-sm muted">Nothing scheduled.</p>}
          <ul className="space-y-2">
            {events.map((e) => (
              <li key={e.id}>
                <Link href={`/applications/${e.applicationId}`} className="surface-2 flex items-start gap-2 rounded-xl p-2.5 text-sm transition hover:ring-1 hover:ring-violet-500/40">
                  <span className={cn("badge mt-0.5", KIND_CLS[e.kind])}>{KIND_LABEL[e.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.title}</span>
                    <span className="text-xs muted">{e.datetime ? fmtDateTime(e.datetime) : fmtDate(e.date)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {s.overdueFU.length > 0 && (
        <section className="card mt-4 border-red-500/40 p-5">
          <h2 className="mb-3 text-base font-semibold text-red-500">Overdue follow-ups</h2>
          <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
            {s.overdueFU.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link href={`/applications/${a.id}`} className="font-medium hover:underline">{a.company} — {a.job_title}</Link>
                <span className="flex items-center gap-2"><StageBadge name={a.status} /><span className="text-xs text-red-500">{fmtDate(a.follow_up_date)}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-4 p-5">
        <h2 className="mb-3 text-base font-semibold">Recently updated</h2>
        <ul className="space-y-1">
          {applications.slice(0, 6).map((a) => (
            <li key={a.id}>
              <Link href={`/applications/${a.id}`} className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 text-sm transition hover:bg-[var(--surface-2)]">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="hero-gradient flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-zinc-900">{initials(a.company)}</span>
                  <span className="truncate"><span className="font-medium">{a.company}</span> <span className="muted">· {a.job_title}</span></span>
                </span>
                <StageBadge name={a.status} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
