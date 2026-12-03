export const DEFAULT_STAGES: { name: string; color: string }[] = [
  { name: "Applied", color: "slate" },
  { name: "Resume Screening", color: "blue" },
  { name: "AI Interview", color: "violet" },
  { name: "Assessment", color: "amber" },
  { name: "Technical Round 1", color: "indigo" },
  { name: "Technical Round 2", color: "indigo" },
  { name: "Managerial Round", color: "cyan" },
  { name: "Director Round", color: "cyan" },
  { name: "HR Discussion", color: "teal" },
  { name: "Offer Received", color: "green" },
  { name: "Selected", color: "emerald" },
  { name: "Rejected", color: "red" },
  { name: "On Hold", color: "orange" },
  { name: "Withdrawn", color: "zinc" },
];

/** Stages that mean the application is no longer in progress. */
export const CLOSED_STAGES = ["Selected", "Rejected", "Withdrawn"];
export const OFFER_STAGES = ["Offer Received", "Selected"];

export const STAGE_COLORS = [
  "slate", "blue", "violet", "amber", "indigo", "cyan", "teal",
  "green", "emerald", "red", "orange", "zinc", "pink",
] as const;

/** Literal class strings so Tailwind can detect them. */
export const COLOR_CLASSES: Record<string, { badge: string; dot: string; bar: string }> = {
  slate: { badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", dot: "bg-slate-400", bar: "bg-slate-400" },
  blue: { badge: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", dot: "bg-blue-500", bar: "bg-blue-500" },
  violet: { badge: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", dot: "bg-violet-500", bar: "bg-violet-500" },
  amber: { badge: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", dot: "bg-amber-500", bar: "bg-amber-500" },
  // key kept as "indigo" for saved data; purple shade to match the design palette
  indigo: { badge: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300", dot: "bg-purple-500", bar: "bg-purple-500" },
  cyan: { badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300", dot: "bg-cyan-500", bar: "bg-cyan-500" },
  teal: { badge: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300", dot: "bg-teal-500", bar: "bg-teal-500" },
  green: { badge: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300", dot: "bg-green-500", bar: "bg-green-500" },
  emerald: { badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300", dot: "bg-emerald-600", bar: "bg-emerald-600" },
  red: { badge: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300", dot: "bg-red-500", bar: "bg-red-500" },
  orange: { badge: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300", dot: "bg-orange-500", bar: "bg-orange-500" },
  zinc: { badge: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300", dot: "bg-zinc-500", bar: "bg-zinc-500" },
  pink: { badge: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300", dot: "bg-pink-500", bar: "bg-pink-500" },
};

export function colorFor(color: string | undefined) {
  return COLOR_CLASSES[color ?? "slate"] ?? COLOR_CLASSES.slate;
}
