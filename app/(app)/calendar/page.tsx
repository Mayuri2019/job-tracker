"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { buildEvents, KIND_CLS, KIND_LABEL, type EventKind, type TrackerEvent } from "@/lib/events";
import { buildICS, cn, downloadFile, fmtDate, fmtDateTime, todayISO } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toICS(events: TrackerEvent[]) {
  return buildICS(events.map((e) => ({
    uid: e.id, title: `[${KIND_LABEL[e.kind]}] ${e.title}`, start: e.datetime ?? e.date, allDay: !e.datetime, url: e.url,
  })));
}

export default function CalendarPage() {
  const { applications, interviews, topics } = useData();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [kinds, setKinds] = useState<Record<EventKind, boolean>>({ interview: true, assessment: true, followup: true, prep: true });
  const today = todayISO();

  const events = useMemo(() => buildEvents(applications, interviews, topics).filter((e) => kinds[e.kind]), [applications, interviews, topics, kinds]);
  const byDay = useMemo(() => {
    const m = new Map<string, TrackerEvent[]>();
    events.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [events]);

  const first = new Date(cursor);
  const offset = (first.getDay() + 6) % 7; // Monday start
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - offset + 1;
    return day >= 1 && day <= daysInMonth ? todayISO(new Date(cursor.getFullYear(), cursor.getMonth(), day)) : null;
  });

  const overdue = events.filter((e) => e.overdue);
  const upcoming = events.filter((e) => !e.done && !e.overdue && e.date >= today).slice(0, 12);

  return (
    <>
      <PageHeader
        title="Calendar"
        sub="Interviews, assessment deadlines, follow-ups and prep tasks"
        actions={<button className="btn" disabled={!events.length} onClick={() => downloadFile("job-tracker.ics", toICS(events.filter((e) => !e.done)), "text/calendar")}>📅 Download all (.ics)</button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(KIND_LABEL) as EventKind[]).map((k) => (
          <label key={k} className={cn("badge cursor-pointer select-none px-2 py-1", kinds[k] ? KIND_CLS[k] : "bg-zinc-100 text-zinc-400 dark:bg-zinc-900")}>
            <input type="checkbox" className="hidden" checked={kinds[k]} onChange={() => setKinds({ ...kinds, [k]: !kinds[k] })} />
            {KIND_LABEL[k]}
          </label>
        ))}
        <span className="badge bg-red-100 px-2 py-1 text-red-700 dark:bg-red-950 dark:text-red-300">● Overdue</span>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div className="card overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between border-b border-zinc-200 p-3 dark:border-zinc-800">
            <button className="btn btn-ghost" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month">←</button>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">{cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
              <button className="btn text-xs" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</button>
            </div>
            <button className="btn btn-ghost" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month">→</button>
          </div>
          <div className="grid grid-cols-7 border-b border-zinc-200 text-center text-xs muted dark:border-zinc-800">
            {WEEKDAYS.map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((iso, i) => {
              const list = iso ? byDay.get(iso) ?? [] : [];
              return (
                <div key={i} className={cn("min-h-20 border-b border-r border-zinc-100 p-1 sm:min-h-24 dark:border-zinc-800", !iso && "bg-zinc-50/50 dark:bg-zinc-900/30")}>
                  {iso && (
                    <>
                      <div className={cn("mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs", iso === today && "bg-violet-600 font-semibold text-white")}>
                        {Number(iso.slice(8))}
                      </div>
                      <div className="space-y-0.5">
                        {list.slice(0, 3).map((e) => (
                          <Link
                            key={e.id}
                            href={`/applications/${e.applicationId}`}
                            title={e.title}
                            className={cn("block truncate rounded px-1 py-0.5 text-[10px] leading-tight sm:text-[11px]", KIND_CLS[e.kind], e.overdue && "ring-1 ring-red-500", e.done && "opacity-50 line-through")}
                          >
                            {e.datetime && new Date(e.datetime).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) + " "}{e.title}
                          </Link>
                        ))}
                        {list.length > 3 && <p className="px-1 text-[10px] muted">+{list.length - 3} more</p>}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <section className="card p-4">
            <h3 className="mb-2 text-sm font-semibold text-red-600 dark:text-red-400">Overdue ({overdue.length})</h3>
            {overdue.length === 0 && <p className="text-sm muted">Nothing overdue 🎉</p>}
            <EventList events={overdue} />
          </section>
          <section className="card p-4">
            <h3 className="mb-2 text-sm font-semibold">Upcoming</h3>
            {upcoming.length === 0 && <p className="text-sm muted">Nothing upcoming.</p>}
            <EventList events={upcoming} />
          </section>
        </div>
      </div>
    </>
  );
}

function EventList({ events }: { events: TrackerEvent[] }) {
  return (
    <ul className="space-y-2">
      {events.map((e) => (
        <li key={e.id} className="flex items-start gap-2 text-sm">
          <span className={cn("badge mt-0.5", KIND_CLS[e.kind])}>{KIND_LABEL[e.kind]}</span>
          <div className="min-w-0 flex-1">
            <Link href={`/applications/${e.applicationId}`} className="block truncate font-medium hover:underline">{e.title}</Link>
            <span className="text-xs muted">{e.datetime ? fmtDateTime(e.datetime) : fmtDate(e.date)}</span>
          </div>
          <button
            className="btn btn-ghost px-1.5 text-xs"
            title="Download .ics"
            onClick={() => downloadFile(`${e.id}.ics`, toICS([e]), "text/calendar")}
          >
            📅
          </button>
        </li>
      ))}
    </ul>
  );
}
