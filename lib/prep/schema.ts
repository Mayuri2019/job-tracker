import { z } from "zod";

/** Shared shape for AI-generated and manual (rule-based) preparation plans. */
export const PrepContentSchema = z.object({
  summary: z.string(),
  estimatedHours: z.number(),
  requiredSkills: z.array(z.string()),
  topics: z.array(
    z.object({
      title: z.string(),
      priority: z.enum(["High", "Medium", "Low"]),
      why: z.string(),
      isSkillGap: z.boolean(),
    }),
  ),
  skillGaps: z.array(z.object({ skill: z.string(), note: z.string() })),
  companyResearch: z.array(
    z.object({ point: z.string(), sourceUrl: z.string().nullable() }),
  ),
  questions: z.array(
    z.object({
      question: z.string(),
      sampleAnswer: z.string(),
      type: z.enum(["Technical", "Behavioral", "Scenario"]),
    }),
  ),
  scenarios: z.array(z.object({ question: z.string(), approach: z.string() })),
  coding: z.array(
    z.object({
      title: z.string(),
      problem: z.string(),
      solution: z.string(),
      language: z.string(),
    }),
  ),
  resources: z.array(z.object({ title: z.string(), url: z.string(), topic: z.string() })),
  checklist: z.array(z.object({ day: z.string(), tasks: z.array(z.string()) })),
});

export type PrepContent = z.infer<typeof PrepContentSchema>;
