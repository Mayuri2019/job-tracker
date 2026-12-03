export type WorkMode = "Remote" | "Hybrid" | "On-site";
export type Priority = "High" | "Medium" | "Low";
export type TopicStatus = "Not Started" | "In Progress" | "Completed";
export const INTERVIEW_STATUSES = [
  "Scheduled",
  "Completed",
  "Awaiting Feedback",
  "Passed",
  "Failed",
  "Rescheduled",
  "Cancelled",
] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export interface Stage {
  id: string;
  user_id: string;
  name: string;
  position: number;
  color: string;
}

export interface Resume {
  id: string;
  user_id: string;
  name: string;
  file_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  resume_text: string | null;
  created_at: string;
}

export interface Application {
  id: string;
  user_id: string;
  company: string;
  job_title: string;
  job_description: string | null;
  job_url: string | null;
  applied_date: string | null;
  location: string | null;
  work_mode: WorkMode | null;
  recruiter_name: string | null;
  recruiter_email: string | null;
  recruiter_phone: string | null;
  expected_salary: string | null;
  resume_id: string | null;
  resume_shared: boolean;
  status: string;
  follow_up_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Interview {
  id: string;
  user_id: string;
  application_id: string;
  round: string;
  scheduled_at: string | null;
  interviewer: string | null;
  meeting_link: string | null;
  instructions: string | null;
  status: InterviewStatus;
  questions: string | null;
  feedback: string | null;
  next_action: string | null;
  created_at: string;
}

export interface PrepPlan {
  id: string;
  user_id: string;
  application_id: string;
  round: string;
  source: "ai" | "manual";
  content: import("./prep/schema").PrepContent;
  created_at: string;
}

export interface PrepTopic {
  id: string;
  user_id: string;
  plan_id: string;
  application_id: string;
  title: string;
  priority: Priority;
  status: TopicStatus;
  due_date: string | null;
  position: number;
}
