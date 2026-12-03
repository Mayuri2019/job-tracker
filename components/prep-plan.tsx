"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { PrepPlan, TopicStatus } from "@/lib/types";
import { cn, errMsg, fmtDate, fmtDateTime } from "@/lib/utils";
import { useData } from "./data-provider";
import { ErrorNote, PriorityBadge, ProgressBar } from "./ui";

const STATUSES: TopicStatus[] = ["Not Started", "In Progress", "Completed"];
const STATUS_CLS: Record<TopicStatus, string> = {
  "Not Started": "",
  "In Progress": "text-amber-700 dark:text-amber-400",
  Completed: "text-green-700 dark:text-green-400",
};

export function planProgress(topics: { status: TopicStatus }[]) {
  if (!topics.length) return 0;
  const done = topics.filter((t) => t.status === "Completed").length;
  const ip = topics.filter((t) => t.status === "In Progress").length;
  return ((done + ip * 0.5) / topics.length) * 100;
}

function Section({ title, children, count, defaultOpen = false }: { title: string; children: React.ReactNode; count?: number; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-lg border border-zinc-200 dark:border-zinc-800">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-medium">
        <span className="text-xs transition group-open:rotate-90">▶</span>
        {title}
        {count !== undefined && <span className="text-xs muted">({count})</span>}
      </summary>
      <div className="border-t border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">{children}</div>
    </details>
  );
}

export function PrepPlanView({ plan }: { plan: PrepPlan }) {
  const { topics: allTopics, interviews, patch, reload } = useData();
  const [error, setError] = useState<string | null>(null);
  const topics = allTopics.filter((t) => t.plan_id === plan.id).sort((a, b) => a.position - b.position);
  const c = plan.content;
  const progress = planProgress(topics);
  const verified = interviews
    .filter((i) => i.application_id === plan.application_id)
    .flatMap((i) => (i.questions ?? "").split("\n").map((q) => q.trim()).filter(Boolean).map((q) => ({ q, round: i.round })));

  const setStatus = async (id: string, status: TopicStatus) => {
    patch((d) => ({ ...d, topics: d.topics.map((t) => (t.id === id ? { ...t, status } : t)) }));
    const { error } = await getSupabase().from("prep_topics").update({ status }).eq("id", id);
    if (error) {
      setError(errMsg(error));
      await reload();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={cn("badge", plan.source === "ai" ? "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300")}>
          {plan.source === "ai" ? "✦ AI-generated plan" : "Manual plan"}
        </span>
        <span className="muted">{plan.round} · created {fmtDateTime(plan.created_at)} · est. {c.estimatedHours}h prep</span>
      </div>
      <p className="text-sm">{c.summary}</p>

      <div>
        <div className="mb-1 flex justify-between text-xs"><span className="font-medium">Preparation progress</span><span className="tabular-nums">{Math.round(progress)}%</span></div>
        <ProgressBar value={progress} />
      </div>
      <ErrorNote msg={error} />

      <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
        {topics.map((t) => {
          const meta = c.topics.find((x) => x.title === t.title);
          return (
            <div key={t.id} className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-3 py-2 text-sm last:border-0 dark:border-zinc-800" data-testid="prep-topic">
              <PriorityBadge p={t.priority} />
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", t.status === "Completed" && "line-through opacity-60")}>{t.title}</p>
                {meta && <p className="text-xs muted">{meta.why}{meta.isSkillGap && <span className="ml-1 font-medium text-red-600 dark:text-red-400">· Skill gap</span>}</p>}
              </div>
              {t.due_date && <span className="text-xs muted">due {fmtDate(t.due_date)}</span>}
              <select
                aria-label={`Status of ${t.title}`}
                className={cn("rounded-md border border-zinc-200 bg-transparent px-2 py-1 text-xs dark:border-zinc-700", STATUS_CLS[t.status])}
                value={t.status}
                onChange={(e) => setStatus(t.id, e.target.value as TopicStatus)}
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          );
        })}
      </div>

      {c.requiredSkills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <span className="text-xs font-medium muted">Required skills:</span>
          {c.requiredSkills.map((s) => <span key={s} className="badge bg-zinc-100 dark:bg-zinc-800">{s}</span>)}
        </div>
      )}

      {c.skillGaps.length > 0 && (
        <Section title="Skill gaps" count={c.skillGaps.length} defaultOpen>
          <ul className="space-y-1.5">{c.skillGaps.map((g) => <li key={g.skill}><span className="font-medium text-red-600 dark:text-red-400">{g.skill}</span> — {g.note}</li>)}</ul>
        </Section>
      )}

      <Section title="Expected questions & sample answers" count={c.questions.length + verified.length}>
        {verified.length > 0 && (
          <div className="mb-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-green-700 dark:text-green-400">✓ Verified — asked in your previous rounds here</p>
            <ul className="list-disc space-y-1 pl-5">{verified.map((v, i) => <li key={i}>{v.q} <span className="text-xs muted">({v.round})</span></li>)}</ul>
          </div>
        )}
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-400">
          {plan.source === "ai" ? "✦ AI-generated practice questions (not verified company questions)" : "Practice questions (curated, not verified company questions)"}
        </p>
        <div className="space-y-3">
          {c.questions.map((q, i) => (
            <details key={i} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
              <summary className="cursor-pointer font-medium"><span className="mr-2 text-xs muted">[{q.type}]</span>{q.question}</summary>
              <p className="mt-2 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{q.sampleAnswer}</p>
            </details>
          ))}
        </div>
      </Section>

      {c.scenarios.length > 0 && (
        <Section title="Scenario-based questions" count={c.scenarios.length}>
          <div className="space-y-3">
            {c.scenarios.map((s, i) => (
              <details key={i} className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800/50">
                <summary className="cursor-pointer font-medium">{s.question}</summary>
                <p className="mt-2 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{s.approach}</p>
              </details>
            ))}
          </div>
        </Section>
      )}

      {c.coding.length > 0 && (
        <Section title="Coding exercises" count={c.coding.length}>
          <div className="space-y-3">
            {c.coding.map((x, i) => (
              <div key={i}>
                <p className="font-medium">{x.title}</p>
                <p className="muted">{x.problem}</p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-violet-600 dark:text-violet-400">Show solution ({x.language})</summary>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-zinc-100">{x.solution}</pre>
                </details>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Company research" count={c.companyResearch.length}>
        <ul className="list-disc space-y-1 pl-5">
          {c.companyResearch.map((r, i) => (
            <li key={i}>{r.point}{r.sourceUrl && <> — <a className="text-violet-600 hover:underline dark:text-violet-400" href={r.sourceUrl} target="_blank" rel="noreferrer">source</a></>}</li>
          ))}
        </ul>
        {plan.source === "ai" && <p className="mt-2 text-xs muted">AI research can be out of date — verify before relying on it.</p>}
      </Section>

      {c.resources.length > 0 && (
        <Section title="Recommended learning resources" count={c.resources.length}>
          <ul className="space-y-1">{c.resources.map((r, i) => <li key={i}><a className="text-violet-600 hover:underline dark:text-violet-400" href={r.url} target="_blank" rel="noreferrer">{r.title}</a> <span className="text-xs muted">· {r.topic}</span></li>)}</ul>
        </Section>
      )}

      <Section title="Preparation checklist" count={c.checklist.length}>
        <div className="space-y-3">
          {c.checklist.map((d) => (
            <div key={d.day}>
              <p className="font-medium">{d.day}</p>
              <ul className="list-disc pl-5 muted">{d.tasks.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
