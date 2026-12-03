# Job Tracker — AI-Powered Job Application & Interview Tracker

Track job applications, customisable interview pipelines, resumes and calendar events, and generate
tailored interview preparation plans (Claude AI or a built-in manual mode).

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Supabase (Postgres + Auth + private Storage) ·
Anthropic Claude API (optional) · Playwright · Vercel.

## Features
- **Dashboard** — totals, active, upcoming interviews, pending assessments, awaiting feedback, offers, rejections,
  overdue follow-ups, prep progress, status distribution, coming-up list.
- **Applications** — full CRUD with all spec fields, search & filters, **table** and **Kanban** (drag & drop) views, CSV export.
- **Interview pipeline** — 14 default stages, fully customisable (add / rename / recolour / reorder / delete) in *Pipeline Settings*.
  Per-application interview rounds with date/time, interviewer, link, instructions, status, questions, feedback, next action,
  and a timeline of the company's interview history.
- **Interview prep** — per company & round: prioritised topics, skill gaps vs your resume, required skills, company research
  (with source links), expected questions + sample answers, scenarios, coding exercises with solutions, resources,
  day-by-day checklist and estimated time. Topic status (Not Started / In Progress / Completed) with progress bars.
  AI-generated practice questions are labelled separately from **verified** questions you actually recorded.
- **Resumes** — upload multiple (private bucket, signed URLs), preview PDFs, download, link to applications, see which
  companies received each resume, compare resume vs JD (AI or keyword mode).
- **Calendar** — month view of interviews, assessment deadlines, follow-ups and prep tasks; overdue highlighting;
  `.ics` download per event or all; in-app reminders bell (overdue + next 48h).
- **Extras** — AI/template recruiter follow-up messages, question bank, light/dark mode, responsive layout.

## 0. Quick start — local database (no setup)
`src/.env.local` contains `NEXT_PUBLIC_DATA_MODE=local`. In this mode the app uses a simple JSON database,
local email/password accounts and private file storage in `src/.data/` (git- and Vercel-ignored). Just run
`npm run dev`, open http://localhost:3000 and **Sign up**. Back up or delete `src/.data/` to keep or reset your data.

> Local mode is for running on your own computer. Vercel's filesystem is not persistent, so the deployed app
> must use Supabase (below). Remove the `NEXT_PUBLIC_DATA_MODE` line to switch back to Supabase.

## 1. Supabase setup (free tier)
1. Create a project at <https://supabase.com>.
2. **SQL Editor → New query** → paste `supabase/schema.sql` → **Run**. This creates tables, row-level security
   (each user sees only their own rows) and the private `resumes` storage bucket.
3. **Project Settings → API**: copy the Project URL and the anon/publishable key.
4. **Authentication → URL Configuration**: set *Site URL* to your deployed URL and add
   `http://localhost:3000/**` and `https://<your-vercel-domain>/**` to *Redirect URLs* (needed for magic links / email confirmation).
5. Optional: *Authentication → Providers → Email* → disable "Confirm email" for instant sign-up while testing.

## 2. Environment variables
Copy `.env.example` → `.env.local` (or put them in the parent `Job_tracker/.env`, which is also loaded in local dev):

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key — safe in the browser; RLS protects data |
| `AI_PROVIDER` | no | `groq` (hosted open-source models), `ollama` (free local models), `openai` or `anthropic`. If unset, the first key found is used. |
| `GROQ_API_KEY` | no | Groq key (https://console.groq.com). Default model `openai/gpt-oss-120b`. Works on Vercel. |
| `OLLAMA_BASE_URL` | no | Default `http://localhost:11434`. Use with `AI_PROVIDER=ollama` and `AI_MODEL=<model from ollama list>`. |
| `OPENAI_BASE_URL` | no | Point the `openai` provider at any OpenAI-compatible host (e.g. Groq, OpenRouter) to use hosted open-source models. |
| `OPENAI_API_KEY` | no | Enables AI features via OpenAI. Server-side only. |
| `ANTHROPIC_API_KEY` | no | Enables AI features via Claude. Server-side only. Without any AI key, manual mode is used. |
| `AI_MODEL` | no | Defaults: OpenAI `gpt-4.1`, Anthropic `claude-opus-5-5` |

> A Claude Code subscription does not include API usage; AI features need a separate key from <https://console.anthropic.com>.
> AI calls use Claude structured outputs with server-side refusal fallbacks enabled.

## 3. Run locally
```bash
npm install
npm run dev          # http://localhost:3000
```

## 4. Tests
```bash
npm run build
npx playwright install chromium   # first time only
npm test                          # logic + access-control tests
E2E_EMAIL=you@example.com E2E_PASSWORD=secret npm test   # + full signed-in flow
```

## 5. Deploy to Vercel
```bash
npx vercel link
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
npx vercel env add ANTHROPIC_API_KEY production   # optional
npx vercel --prod
```
Then add the production URL to Supabase *Redirect URLs* (step 1.4).

## Security notes
- All tables use row-level security keyed on `auth.uid()`; resumes live in a private bucket under `<user-id>/…`
  and are only reachable through short-lived signed URLs.
- `proxy.ts` refreshes sessions and redirects signed-out visitors to `/login`; API routes verify the user server-side.
- The AI key stays on the server (`app/api/ai/*`). `.env*` files are git- and Vercel-ignored.

## Project structure
```
app/(app)/*        authenticated pages (dashboard, applications, calendar, prep, resumes, questions, settings)
app/api/ai/*       server routes: prep plan, resume compare, follow-up draft, AI status
app/login, auth/   email auth (password, sign-up, magic link)
components/        UI, data provider, forms, prep-plan view
lib/               types, utils (CSV/ICS), events/reminders, Supabase clients, Claude client, manual prep engine
supabase/schema.sql
tests/             Playwright tests
```
