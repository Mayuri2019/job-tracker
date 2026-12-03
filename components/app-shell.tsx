"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CLOSED_STAGES, colorFor } from "@/lib/constants";
import { buildEvents, buildReminders, KIND_CLS, KIND_LABEL } from "@/lib/events";
import { getSupabase } from "@/lib/supabase/client";
import { cn, fmtDate, fmtDateTime } from "@/lib/utils";
import { useData } from "./data-provider";
import { Icon, LogoMark } from "./icons";
import { ErrorNote, Spinner } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/applications", label: "Applications", icon: "briefcase" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/prep", label: "Interview Prep", icon: "sparkles" },
  { href: "/resumes", label: "Resumes", icon: "file" },
  { href: "/questions", label: "Question Bank", icon: "help" },
];

const TITLES: Record<string, string> = {
  dashboard: "Overview", applications: "Applications", calendar: "Calendar", prep: "Interview Prep",
  resumes: "Resumes", questions: "Question Bank", settings: "Pipeline Settings",
};

function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with class set by pre-paint script
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };
  return (
    <button className="nav-item w-full" onClick={toggle} aria-label="Toggle dark mode">
      <Icon name={dark ? "sun" : "moon"} />
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}

function Reminders() {
  const { applications, interviews, topics } = useData();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const reminders = useMemo(
    () => buildReminders(buildEvents(applications, interviews, topics)),
    [applications, interviews, topics],
  );
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const overdue = reminders.filter((r) => r.overdue).length;
  return (
    <div className="relative" ref={ref}>
      <button className="btn relative px-2.5" onClick={() => setOpen(!open)} aria-label="Reminders">
        <Icon name="bell" />
        {reminders.length > 0 && (
          <span className={cn("absolute -right-1.5 -top-1.5 rounded-full px-1.5 text-[10px] font-semibold text-white", overdue ? "bg-red-600" : "bg-violet-500")}>
            {reminders.length}
          </span>
        )}
      </button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 max-h-96 w-80 overflow-y-auto p-2 shadow-2xl">
          <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide muted">Reminders</p>
          {reminders.length === 0 && <p className="px-2 py-3 text-sm muted">You&apos;re all caught up.</p>}
          {reminders.map((r) => (
            <Link
              key={r.id}
              href={`/applications/${r.applicationId}`}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-2 py-2 text-sm hover:bg-[var(--surface-2)]"
            >
              <div className="flex items-center gap-2">
                <span className={cn("badge", KIND_CLS[r.kind])}>{KIND_LABEL[r.kind]}</span>
                {r.overdue && <span className="badge bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">Overdue</span>}
              </div>
              <p className="mt-1 font-medium">{r.title}</p>
              <p className="text-xs muted">{r.datetime ? fmtDateTime(r.datetime) : fmtDate(r.date)}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarSearch() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form
      className="relative mb-5"
      onSubmit={(e) => {
        e.preventDefault();
        const q = ref.current?.value.trim() ?? "";
        if (window.location.pathname === "/applications") window.dispatchEvent(new CustomEvent("app-search", { detail: q }));
        router.push(`/applications${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      }}
    >
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted"><Icon name="search" /></span>
      <input ref={ref} className="input pl-9 pr-12" placeholder="Search..." aria-label="Quick search" />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border px-1.5 text-[10px] muted" style={{ borderColor: "var(--border)" }}>
        Ctrl K
      </kbd>
    </form>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user, loading, error, applications, interviews, topics, stageColor } = useData();
  const [menu, setMenu] = useState(false);

  const counts = useMemo(() => {
    const events = buildEvents(applications, interviews, topics);
    return {
      "/dashboard": buildReminders(events).length,
      "/applications": applications.filter((a) => !CLOSED_STAGES.includes(a.status)).length,
      "/calendar": events.filter((e) => e.overdue).length,
    } as Record<string, number>;
  }, [applications, interviews, topics]);

  const pinned = useMemo(
    () => applications.filter((a) => !CLOSED_STAGES.includes(a.status)).slice(0, 3),
    [applications],
  );

  const signOut = async () => {
    await getSupabase().auth.signOut();
    window.location.href = "/login";
  };

  const section = path.split("/")[1] ?? "dashboard";
  const crumb = path.startsWith("/applications/new") ? "New application"
    : /^\/applications\/[^/]+$/.test(path) ? applications.find((a) => a.id === path.split("/")[2])?.company ?? "Application"
    : TITLES[section] ?? "";

  return (
    <div className="flex min-h-screen">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r p-4 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0",
          menu ? "translate-x-0" : "-translate-x-full",
        )}
        style={{ background: "var(--bg)", borderColor: "var(--border)" }}
      >
        <Link href="/dashboard" className="mb-5 flex items-center gap-2.5 px-1 pt-1">
          <LogoMark />
          <span className="text-lg font-bold tracking-tight">JOB TRACKER</span>
        </Link>

        <SidebarSearch />

        <p className="mb-2 px-2 text-xs font-medium muted">Main Menu</p>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => {
            const active = path === n.href || path.startsWith(n.href + "/");
            const count = counts[n.href];
            return (
              <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className={cn("nav-item", active && "nav-item-active")}>
                <Icon name={n.icon} />
                <span className="flex-1">{n.label}</span>
                {!!count && <span className={n.href === "/applications" ? "count-badge bg-zinc-600" : "count-badge"}>{count}</span>}
              </Link>
            );
          })}
        </nav>

        {pinned.length > 0 && (
          <>
            <p className="mb-2 mt-6 px-2 text-xs font-medium muted">Active applications</p>
            <div className="flex flex-col gap-1">
              {pinned.map((a) => {
                const upcoming = interviews.filter((i) => i.application_id === a.id && i.status === "Scheduled").length;
                return (
                  <Link key={a.id} href={`/applications/${a.id}`} onClick={() => setMenu(false)} className="nav-item">
                    <span className={cn("h-4 w-4 shrink-0 rounded-full", colorFor(stageColor(a.status)).dot)} />
                    <span className="flex-1 truncate">{a.company}</span>
                    {upcoming > 0 && <span className="count-badge">{upcoming}</span>}
                  </Link>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-auto space-y-1 pt-6">
          <Link href="/settings" onClick={() => setMenu(false)} className={cn("nav-item", path === "/settings" && "nav-item-active")}>
            <Icon name="settings" /> Pipeline settings
          </Link>
          <ThemeToggle />
          <button className="nav-item w-full" onClick={signOut}><Icon name="logout" /> Sign out</button>
          <p className="truncate px-3 pb-2 text-xs muted" title={user?.email}>{user?.email}</p>

          <div className="hero-gradient-purple rounded-2xl p-4 text-white">
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-medium">AI powered</span>
            <p className="mt-2 text-sm font-semibold leading-snug">Prepare smarter for your next interview</p>
            <Link href="/prep" onClick={() => setMenu(false)} className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100">
              <Icon name="sparkles" /> Open Interview Prep
            </Link>
          </div>
        </div>
      </aside>
      {menu && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMenu(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b px-4 py-3 backdrop-blur md:px-8" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--bg) 85%, transparent)" }}>
          <button className="btn px-2.5 md:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <nav className="flex min-w-0 flex-1 items-center gap-2 text-sm" aria-label="Breadcrumb">
            <Link href="/dashboard" className="flex items-center gap-1.5 muted hover:text-[var(--text)]"><Icon name="home" /> Dashboard</Link>
            {crumb && section !== "dashboard" && <><span className="muted">/</span><span className="truncate font-medium">{crumb}</span></>}
            {section === "dashboard" && <><span className="muted">/</span><span className="font-medium">Overview</span></>}
          </nav>
          <Link href="/applications/new" className="btn btn-primary"><Icon name="plus" /> <span className="hidden sm:inline">New application</span></Link>
          <Reminders />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">
          {error && <div className="mb-4"><ErrorNote msg={error} /></div>}
          {loading ? <div className="py-20 text-center"><Spinner label="Loading your workspace…" /></div> : children}
        </main>
      </div>
    </div>
  );
}
