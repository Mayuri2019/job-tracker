# TASKS — AI Job Application & Interview Tracker

Status legend: `[x]` done & verified · `[~]` implemented, not yet verified · `[ ]` not started

## Phase 0 — Setup
- [x] Inspect project directory (only `.env` with `VERCEL_TOKEN` + spec existed)
- [x] Scaffold Next.js 16 + TypeScript + Tailwind v4 in `Job_tracker/src`
- [x] Install minimal deps: Supabase JS/SSR, Anthropic SDK, zod, Playwright
- [ ] Supabase project created + `supabase/schema.sql` applied (needs user's Supabase keys)

## Phase 1 — Dashboard & Application Tracker
- [~] Email auth (password + magic link), protected routes via `proxy.ts`
- [~] Application CRUD (all spec fields)
- [~] Search + filter (status, work mode, text)
- [~] Table view + Kanban board (drag & drop between stages)
- [~] Dashboard KPIs (total, active, upcoming interviews, pending assessments, awaiting feedback, offers, rejected, overdue follow-ups, prep progress)
- [~] Status distribution chart

## Phase 2 — Interview Rounds & Resumes
- [~] Default 14 stages, seeded per user
- [~] Customisable stages (add / rename / reorder / delete)
- [~] Interview rounds per application (date/time, interviewer, link, instructions, status, questions, feedback, next action)
- [~] Interview history timeline per company
- [~] Resume upload (private Supabase Storage bucket), preview/download via signed URLs
- [~] Associate resume with application + "shared with recruiter" tracking
- [~] Resumes page shows which companies each resume was shared with

## Phase 3 — AI Prep & Progress
- [~] Configurable AI provider: Anthropic (`ANTHROPIC_API_KEY`), OpenAI (`OPENAI_API_KEY`, untested — no key)
- [x] Ollama local open-source provider — verified end to end with gemma3:1b (prep plan ~2 min, follow-up draft)
- [x] Groq hosted open-source provider (default `openai/gpt-oss-120b`) — verified end to end (prep plan 12 s, follow-up draft); works on Vercel
- [~] Manual (rule-based) preparation mode fallback — no API key needed
- [~] Topics w/ priority, skill gaps, questions + sample answers, scenarios, coding, resources, checklist, estimated time
- [~] AI-generated vs verified (actually asked) questions clearly labelled
- [~] Topic status: Not Started / In Progress / Completed + overall progress
- [~] AI resume vs JD comparison

## Phase 4 — Calendar, Reminders, Extras
- [~] Month calendar: interviews, assessment deadlines, follow-ups, prep tasks
- [~] Overdue + upcoming highlighting
- [~] .ics download (single event + all events)
- [~] In-app reminders panel
- [~] AI recruiter follow-up message (with template fallback)
- [~] Question bank from previous interviews
- [~] CSV export
- [~] Light / dark mode

## Phase 5 — Testing & Deployment
- [x] `npm run build` passes (typecheck + lint clean, 0 errors)
- [x] Playwright: 7 passed (manual prep spec example, skill gaps, CSV, ICS, auth redirects, API 401)
- [x] Local DB mode (`NEXT_PUBLIC_DATA_MODE=local`): JSON database + local accounts + private file storage in `.data/`
- [x] Playwright signed-in flow passes in local mode (8/8 tests)
- [x] Fixed: default stages seeded twice on first load (React dev double effect) → duplicate "Applied" stage
- [x] Verified local file storage: owner can upload/download/delete; other user 403; signed out 401
- [ ] Supabase mode end-to-end (tables not yet created in the Supabase project)
- [ ] Local review by user (dev server running at http://localhost:3000)
- [x] Vercel deployment — https://job-tracker-gray-eight.vercel.app (login 200, signed-out redirect, Groq AI configured, API 401 when signed out, local-DB endpoints disabled)
- [x] Supabase schema applied; email confirmation disabled
- [x] Live per-user isolation verified: user B cannot read/update/delete/spoof user A's rows (0 rows / 403); A's resume not downloadable by B or via public URL; bucket private
- [x] Live Playwright suite passes on https://job-tracker-gray-eight.vercel.app (3/3 incl. full signed-in flow)
- [x] Live AI (Groq gpt-oss-120b): Senior SDET plan in 12 s — Java/Selenium/Playwright/REST Assured High, Jenkins Medium; AI follow-up draft OK
- [x] Live feature sweep (15/15 pass, no browser errors): resume upload/download/preview, application with resume, interview round, .ics, manual prep + skill gaps, email templates, AI resume compare, search + CSV, Kanban move saved to DB, calendar, stage add/rename/delete, question bank, delete cascades (rounds/plans/topics), resume delete removes stored file
- [x] Fixed: PDF resume + text-only AI (Groq) gave a meaningless comparison → now asks to paste resume text; prep plans no longer invent skill gaps from unreadable PDFs (verified live)
- [x] GitHub repo https://github.com/Mayuri2019/job-tracker (pushed, no secrets committed)
- [x] README with setup instructions
