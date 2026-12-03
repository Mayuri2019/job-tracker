import { NextResponse } from "next/server";
import { LOCAL_MODE } from "./mode";
import { getServerSupabase } from "./supabase/server";
import type { Application, Resume } from "./types";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Returns an authenticated Supabase client + user, or null if not signed in. */
export async function requireUser() {
  if (!LOCAL_MODE && (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) return null;
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return { supabase, user: data.user };
}

export type ServerSupabase = Awaited<ReturnType<typeof getServerSupabase>>;

export async function loadApplication(supabase: ServerSupabase, id: string) {
  const { data, error } = await supabase.from("applications").select("*").eq("id", id).single();
  if (error || !data) throw new Error("Application not found.");
  return data as Application;
}

export async function loadResume(supabase: ServerSupabase, id: string | null) {
  if (!id) return null;
  const { data } = await supabase.from("resumes").select("*").eq("id", id).single();
  if (!data) return null;
  const resume = data as Resume;
  const file = await supabase.storage.from("resumes").download(resume.file_path);
  return { resume, bytes: file.data ? await file.data.arrayBuffer() : null };
}
