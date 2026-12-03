"use client";
import type { User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_STAGES } from "@/lib/constants";
import { getSupabase } from "@/lib/supabase/client";
import type { Application, Interview, PrepPlan, PrepTopic, Resume, Stage } from "@/lib/types";
import { errMsg } from "@/lib/utils";

export interface AppData {
  user: User | null;
  stages: Stage[];
  applications: Application[];
  interviews: Interview[];
  resumes: Resume[];
  plans: PrepPlan[];
  topics: PrepTopic[];
}

interface Ctx extends AppData {
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /** Optimistically patch local state (call reload() or rely on DB write separately). */
  patch: (fn: (d: AppData) => AppData) => void;
  stageColor: (name: string) => string;
}

const DataContext = createContext<Ctx | null>(null);

// Shared across concurrent reloads (React dev mode runs effects twice) so default stages are seeded once.
let seeding: Promise<void> | null = null;

async function loadStages(userId: string): Promise<Stage[]> {
  const sb = getSupabase();
  const fetchStages = async () => {
    const r = await sb.from("stages").select("*").order("position");
    if (r.error) throw r.error;
    return r.data as Stage[];
  };
  let stages = await fetchStages();
  if (!stages.length) {
    seeding ??= (async () => {
      const r = await sb.from("stages").insert(DEFAULT_STAGES.map((s, i) => ({ ...s, position: i, user_id: userId })));
      if (r.error) throw r.error;
    })().finally(() => { seeding = null; });
    await seeding;
    stages = await fetchStages();
  }
  // Remove duplicate stage names (keep the first), e.g. from an earlier double seed.
  const seen = new Set<string>();
  const dupes = stages.filter((s) => (seen.has(s.name) ? true : (seen.add(s.name), false)));
  for (const d of dupes) await sb.from("stages").delete().eq("id", d.id);
  return dupes.length ? stages.filter((s) => !dupes.includes(s)) : stages;
}

const EMPTY: AppData ={ user: null, stages: [], applications: [], interviews: [], resumes: [], plans: [], topics: [] };

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const sb = getSupabase();
      const { data: u } = await sb.auth.getUser();
      if (!u.user) {
        window.location.href = "/login";
        return;
      }
      const stages = await loadStages(u.user.id);
      const [apps, ivs, res, plans, topics] = await Promise.all([
        sb.from("applications").select("*").order("updated_at", { ascending: false }),
        sb.from("interviews").select("*").order("scheduled_at", { ascending: true, nullsFirst: false }),
        sb.from("resumes").select("*").order("created_at", { ascending: false }),
        sb.from("prep_plans").select("*").order("created_at", { ascending: false }),
        sb.from("prep_topics").select("*").order("position"),
      ]);
      const firstErr = [apps, ivs, res, plans, topics].find((r) => r.error)?.error;
      if (firstErr) throw firstErr;
      setData({
        user: u.user,
        stages,
        applications: apps.data as Application[],
        interviews: ivs.data as Interview[],
        resumes: res.data as Resume[],
        plans: plans.data as PrepPlan[],
        topics: topics.data as PrepTopic[],
      });
      setError(null);
    } catch (e) {
      const m = errMsg(e);
      setError(
        /relation .* does not exist|Could not find the table|schema cache/i.test(m)
          ? `Database tables are missing. Run supabase/schema.sql in the Supabase SQL editor, then refresh. (Details: ${m})`
          : /permission denied|row-level security/i.test(m)
            ? `Database permission error — re-run supabase/schema.sql, then refresh. (Details: ${m})`
            : m,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void reload();
  }, [reload]);

  const patch = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);
  const stageColor = useCallback(
    (name: string) => data.stages.find((s) => s.name === name)?.color ?? "slate",
    [data.stages],
  );

  const value = useMemo(
    () => ({ ...data, loading, error, reload, patch, stageColor }),
    [data, loading, error, reload, patch, stageColor],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
