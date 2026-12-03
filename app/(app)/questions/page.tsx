"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

export default function QuestionBank() {
  const { applications, interviews, plans } = useData();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"verified" | "practice">("verified");

  const verified = useMemo(() => interviews.flatMap((i) => {
    const app = applications.find((a) => a.id === i.application_id);
    return (i.questions ?? "").split("\n").map((x) => x.trim()).filter(Boolean)
      .map((question, n) => ({ key: `${i.id}-${n}`, question, round: i.round, company: app?.company ?? "", appId: i.application_id, date: i.scheduled_at }));
  }), [interviews, applications]);

  const practice = useMemo(() => plans.flatMap((p) => {
    const app = applications.find((a) => a.id === p.application_id);
    return p.content.questions.map((x, n) => ({ key: `${p.id}-${n}`, ...x, company: app?.company ?? "", round: p.round, appId: p.application_id, source: p.source }));
  }), [plans, applications]);

  const term = q.toLowerCase();
  const v = verified.filter((x) => !term || `${x.question} ${x.company} ${x.round}`.toLowerCase().includes(term));
  const p = practice.filter((x) => !term || `${x.question} ${x.company} ${x.round}`.toLowerCase().includes(term));

  return (
    <>
      <PageHeader title="Question bank" sub="Questions you were actually asked, plus practice questions from your prep plans" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="seg">
          <button data-active={tab === "verified"} onClick={() => setTab("verified")}>✓ Asked in interviews ({verified.length})</button>
          <button data-active={tab === "practice"} onClick={() => setTab("practice")}>Practice ({practice.length})</button>
        </div>
        <input className="input max-w-xs" placeholder="Search questions…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {tab === "verified" ? (
        v.length === 0 ? (
          <Empty title="No recorded questions yet">Record the questions you were asked when you add or edit an interview round.</Empty>
        ) : (
          <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
            {v.map((x) => (
              <div key={x.key} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <span className="badge bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">Verified</span>
                <p className="min-w-0 flex-1">{x.question}</p>
                <Link href={`/applications/${x.appId}`} className="text-xs muted hover:underline">{x.company} · {x.round} · {fmtDate(x.date)}</Link>
              </div>
            ))}
          </div>
        )
      ) : p.length === 0 ? (
        <Empty title="No practice questions yet">Generate a preparation plan to get tailored practice questions.</Empty>
      ) : (
        <div className="space-y-2">
          {p.map((x) => (
            <details key={x.key} className="card p-4 text-sm">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                <span className="badge bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">{x.source === "ai" ? "✦ AI-generated" : "Curated"}</span>
                <span className="badge bg-zinc-100 dark:bg-zinc-800">{x.type}</span>
                <span className="min-w-0 flex-1 font-medium">{x.question}</span>
                <span className="text-xs muted">{x.company} · {x.round}</span>
              </summary>
              <p className="mt-3 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{x.sampleAnswer}</p>
            </details>
          ))}
        </div>
      )}
    </>
  );
}
