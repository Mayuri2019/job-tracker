// Server-only: JSON-file database for local mode. Lives in <project>/.data (git- and Vercel-ignored).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { LocalQuery, LocalResult, Row } from "./query-builder";

const DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DIR, "db.json");
export const UPLOADS_DIR = path.join(DIR, "uploads");

export const TABLES = ["stages", "resumes", "applications", "interviews", "prep_plans", "prep_topics"] as const;

interface User { id: string; email: string; password_hash: string; created_at: string }
interface Session { token: string; user_id: string; expires_at: string }
interface DB { users: User[]; sessions: Session[]; tables: Record<string, Row[]> }

const DEFAULTS: Record<string, Row> = {
  stages: { position: 0, color: "slate" },
  resumes: { mime_type: null, size_bytes: null, resume_text: null },
  applications: {
    job_description: null, job_url: null, applied_date: null, location: null, work_mode: null,
    recruiter_name: null, recruiter_email: null, recruiter_phone: null, expected_salary: null,
    resume_id: null, resume_shared: false, status: "Applied", follow_up_date: null, notes: null,
  },
  interviews: {
    scheduled_at: null, interviewer: null, meeting_link: null, instructions: null, status: "Scheduled",
    questions: null, feedback: null, next_action: null,
  },
  prep_plans: { source: "manual" },
  prep_topics: { priority: "Medium", status: "Not Started", due_date: null, position: 0 },
};

function load(): DB {
  if (!fs.existsSync(FILE)) return { users: [], sessions: [], tables: Object.fromEntries(TABLES.map((t) => [t, []])) };
  const db = JSON.parse(fs.readFileSync(FILE, "utf8")) as DB;
  for (const t of TABLES) db.tables[t] ??= [];
  return db;
}

function save(db: DB) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, FILE);
}

// Serialise all access so concurrent requests can't clobber each other.
let queue: Promise<unknown> = Promise.resolve();
function withDB<T>(fn: (db: DB) => T, write: boolean): Promise<T> {
  const run = queue.then(() => {
    const db = load();
    const result = fn(db);
    if (write) save(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

// ───────────── Auth ─────────────
function hash(password: string, salt = crypto.randomBytes(16).toString("hex")) {
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}
function verify(password: string, stored: string) {
  const [salt, h] = stored.split(":");
  const a = Buffer.from(h, "hex");
  const b = crypto.scryptSync(password, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function newSession(db: DB, userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions.push({ token, user_id: userId, expires_at: new Date(Date.now() + 30 * 86400000).toISOString() });
  return token;
}
export const publicUser = (u: User) => ({ id: u.id, email: u.email, user_metadata: {}, created_at: u.created_at });

export function signUp(email: string, password: string) {
  return withDB((db) => {
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (password.length < 6) throw new Error("Password must be at least 6 characters.");
    if (db.users.some((u) => u.email === email)) throw new Error("An account with this email already exists. Sign in instead.");
    const user: User = { id: crypto.randomUUID(), email, password_hash: hash(password), created_at: new Date().toISOString() };
    db.users.push(user);
    return { user: publicUser(user), token: newSession(db, user.id) };
  }, true);
}

export function signIn(email: string, password: string) {
  return withDB((db) => {
    const user = db.users.find((u) => u.email === email.trim().toLowerCase());
    if (!user || !verify(password, user.password_hash)) throw new Error("Incorrect email or password.");
    db.sessions = db.sessions.filter((s) => new Date(s.expires_at) > new Date());
    return { user: publicUser(user), token: newSession(db, user.id) };
  }, true);
}

export function signOut(token: string) {
  return withDB((db) => { db.sessions = db.sessions.filter((s) => s.token !== token); }, true);
}

export function userFromToken(token: string | undefined) {
  if (!token) return Promise.resolve(null);
  return withDB((db) => {
    const s = db.sessions.find((x) => x.token === token && new Date(x.expires_at) > new Date());
    const u = s && db.users.find((x) => x.id === s.user_id);
    return u ? publicUser(u) : null;
  }, false);
}

// ───────────── Queries (row-level isolation by user_id) ─────────────
function cmp(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

export function runQuery(userId: string, q: LocalQuery): Promise<LocalResult> {
  if (!(TABLES as readonly string[]).includes(q.table)) {
    return Promise.resolve({ data: null, error: { message: `Unknown table ${q.table}` } });
  }
  return withDB((db) => {
    const rows = db.tables[q.table];
    const match = (r: Row) => r.user_id === userId && q.filters.every((f) => r[f.col] === f.val);
    let out: Row[] = [];

    if (q.op === "select") {
      out = rows.filter(match);
      for (const o of [...q.order].reverse()) {
        out.sort((x, y) => {
          const a = x[o.col], b = y[o.col];
          if (a == null || b == null) return a == null && b == null ? 0 : (a == null) === o.nullsFirst ? -1 : 1;
          return o.ascending ? cmp(a, b) : cmp(b, a);
        });
      }
      if (q.limit) out = out.slice(0, q.limit);
    } else if (q.op === "insert") {
      const now = new Date().toISOString();
      const list = Array.isArray(q.values) ? q.values : [q.values ?? {}];
      out = list.map((v) => ({
        ...DEFAULTS[q.table],
        ...v,
        id: crypto.randomUUID(),
        user_id: userId,
        created_at: now,
        ...(q.table === "applications" ? { updated_at: now } : {}),
      }));
      rows.push(...out);
    } else if (q.op === "update") {
      const { id: _i, user_id: _u, ...vals } = (q.values ?? {}) as Row;
      out = rows.filter(match);
      out.forEach((r) => Object.assign(r, vals));
    } else {
      const del = rows.filter(match);
      const ids = new Set(del.map((r) => r.id));
      db.tables[q.table] = rows.filter((r) => !ids.has(r.id));
      // Emulate foreign-key cascades.
      const drop = (t: string, col: string) => { db.tables[t] = db.tables[t].filter((r) => !ids.has(r[col] as string)); };
      if (q.table === "applications") { drop("interviews", "application_id"); drop("prep_plans", "application_id"); drop("prep_topics", "application_id"); }
      if (q.table === "prep_plans") drop("prep_topics", "plan_id");
      if (q.table === "resumes") db.tables.applications.forEach((a) => { if (ids.has(a.resume_id as string)) a.resume_id = null; });
      out = del;
    }

    if (q.single) {
      if (out.length !== 1) return { data: null, error: { message: out.length ? "Multiple rows returned" : "Row not found" } };
      return { data: q.op === "select" || q.returning ? out[0] : null, error: null };
    }
    return { data: q.op === "select" || q.returning ? out : null, error: null };
  }, q.op !== "select");
}

// ───────────── Files ─────────────
export function filePath(userId: string, p: string) {
  const norm = path.posix.normalize(p);
  if (!norm.startsWith(`${userId}/`) || norm.includes("..")) throw new Error("Access denied.");
  return path.join(UPLOADS_DIR, ...norm.split("/"));
}
