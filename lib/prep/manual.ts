import type { Priority } from "../types";
import { addDays, daysBetween, todayISO } from "../utils";
import { GENERIC_CODING, KNOWLEDGE, ROUND_GUIDANCE } from "./knowledge";
import type { PrepContent } from "./schema";

export interface PrepInput {
  company: string;
  jobTitle: string;
  jobDescription: string;
  round: string;
  resumeText: string;
  interviewDate: string | null; // YYYY-MM-DD
  verifiedQuestions?: string[];
}

const BUMP: Record<Priority, Priority> = { Low: "Medium", Medium: "High", High: "High" };
const RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };

/**
 * Rule-based preparation plan used when no AI key is configured (or the AI call fails).
 * Tailors topics to skills found in the job description, the candidate's resume text
 * and the interview round.
 */
export function generateManualPrep(input: PrepInput): PrepContent {
  const jd = `${input.jobTitle}\n${input.jobDescription}`;
  const resume = input.resumeText ?? "";
  const technicalRound = /technical|assess|coding|ai interview|screen/i.test(input.round);

  const matched = KNOWLEDGE.filter((k) => k.match.test(jd));
  const topics: PrepContent["topics"] = [];
  const skillGaps: PrepContent["skillGaps"] = [];
  let hours = 0;

  for (const k of matched) {
    const inResume = resume ? k.match.test(resume) : null;
    const gap = inResume === false;
    if (gap) skillGaps.push({ skill: k.skill, note: `Mentioned in the job description but not found in your resume text — expect probing questions.` });
    for (const t of k.topics) {
      let p = t.weight;
      if (gap) p = BUMP[p];
      if (!technicalRound && p === "High" && !/strategy|lead/i.test(t.title)) p = "Medium";
      topics.push({
        title: t.title,
        priority: p,
        why: `${k.skill} is listed in the job description${gap ? " and is a gap in your resume" : ""}.`,
        isSkillGap: gap,
      });
    }
    hours += k.hours * (gap ? 1.5 : 1);
  }

  const roundExtras = ROUND_GUIDANCE.filter((r) => r.match.test(input.round));
  for (const r of roundExtras) {
    for (const t of r.topics) {
      if (!topics.some((x) => x.title === t.title)) {
        topics.push({ title: t.title, priority: t.weight, why: `Commonly assessed in a ${input.round}.`, isSkillGap: false });
        hours += 1;
      }
    }
  }

  topics.push({
    title: `${input.company}: product, business model & recent news`,
    priority: "Medium",
    why: "Shows genuine interest and helps you tailor answers.",
    isSkillGap: false,
  });
  hours += 1;

  if (matched.length === 0) {
    topics.unshift({
      title: `Core skills for ${input.jobTitle} (map each JD requirement to an example from your experience)`,
      priority: "High",
      why: "No specific technologies were recognised in the job description — prepare from the JD directly.",
      isSkillGap: false,
    });
    hours += 2;
  }

  topics.sort((a, b) => RANK[a.priority] - RANK[b.priority]);

  const questions = [
    ...matched.flatMap((k) => k.questions),
    ...roundExtras.flatMap((r) => r.questions),
  ];
  const scenarios = matched.flatMap((k) => k.scenarios);
  let coding = technicalRound ? matched.flatMap((k) => k.coding) : [];
  if (technicalRound && coding.length < 2) coding = [...coding, ...GENERIC_CODING].slice(0, 3);
  const resources = matched.flatMap((k) => k.resources.map((r) => ({ ...r, topic: k.skill })));

  // Checklist across the days until the interview (min 1, max 7 days).
  const today = todayISO();
  const days = input.interviewDate ? Math.min(7, Math.max(1, daysBetween(today, input.interviewDate))) : 3;
  const checklist: PrepContent["checklist"] = [];
  const perDay = Math.ceil(topics.length / days);
  for (let d = 0; d < days; d++) {
    const slice = topics.slice(d * perDay, (d + 1) * perDay).map((t) => `Study: ${t.title}`);
    const tasks = [...slice];
    if (d === 0) tasks.unshift("Re-read the job description and highlight every required skill");
    if (d === days - 1) {
      tasks.push("Practise answers to the expected questions out loud", "Prepare 3 questions to ask the interviewer", "Test meeting link, camera & mic");
    }
    if (tasks.length) checklist.push({ day: `Day ${d + 1} (${addDays(today, d)})`, tasks });
  }

  return {
    summary: `Manual preparation plan for the ${input.round} at ${input.company} (${input.jobTitle}). Generated from keywords in the job description${resume ? " and your resume text" : ""}. Add an AI key for a deeper, fully tailored plan.`,
    estimatedHours: Math.round(hours * 2) / 2,
    requiredSkills: matched.map((k) => k.skill),
    topics,
    skillGaps,
    companyResearch: [
      { point: `Read ${input.company}'s careers / engineering pages and recent announcements.`, sourceUrl: `https://www.google.com/search?q=${encodeURIComponent(input.company + " engineering blog")}` },
      { point: `Check candidate interview reviews for ${input.company} (treat as unverified).`, sourceUrl: `https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(input.company)}` },
    ],
    questions,
    scenarios,
    coding,
    resources,
    checklist,
  };
}
