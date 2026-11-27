export type ThemeId = "sunny" | "paper" | "minimal" | "dark_focus" | "pastel" | "midnight";

export interface Profile {
  full_name: string;
  education_level: string | null;
  institution: string | null;
  course: string | null;
  semester: string | null;
  learning_goal: string | null;
  timezone: string;
  avatar_url: string | null;
  onboarding_completed: boolean;
}

export interface Preferences {
  theme: ThemeId;
  accent_color: string;
  daily_study_target: number;
  preferred_start_time: string | null;
  preferred_end_time: string | null;
  weekly_holidays: string[];
  notifications_enabled: boolean;
  reminder_lead_minutes: number;
}

export interface Me {
  id: string;
  email: string;
  auth_provider: "email" | "google";
  profile: Profile;
  preferences: Preferences;
}

export interface Task {
  id: string;
  title: string;
  subject: string | null;
  subject_color: string | null;
  duration_minutes: number;
  priority: "low" | "medium" | "high";
  status: "pending" | "completed" | "skipped";
  scheduled_date: string;
}

export interface DashboardSummary {
  today: string;
  today_tasks: Task[];
  today_completion: number;
  streak_days: number;
  best_streak: number;
  week_minutes: number[];
  week_target_minutes: number;
  syllabus_completion: number;
  active_planners: number;
  exam: { planner_title: string; exam_date: string; days_left: number } | null;
  continue_planner: {
    id: string;
    title: string;
    current_week: number;
    total_weeks: number;
    week_progress: number;
    overall_progress: number;
    next_task: string | null;
  } | null;
  month_active_days: number[];
  subjects: { name: string; color: string; completed_topics: number; total_topics: number }[];
  // Optional: offline copies saved by older app versions may not have these yet.
  week_focus?: { date: string; subjects: { name: string; color: string }[]; tasks_total: number; tasks_done: number }[];
  routine_today?: { start_time: string | null; end_time: string | null; title: string; details: string }[];
  study_rules?: string[];
}

export type Priority = "low" | "medium" | "high";
export type PlannerType = "exam" | "semester" | "skill_learning" | "personal";
export type PlannerStatus = "draft" | "active" | "completed" | "archived";
export type TopicStatus = "not_started" | "in_progress" | "completed";

export interface PlannerSummary {
  id: string;
  title: string;
  description: string | null;
  planner_type: PlannerType;
  status: PlannerStatus;
  start_date: string;
  end_date: string;
  exam_date: string | null;
  study_rules: string;
  weekly_hours_target: number | null;
  subject_count: number;
  topics_total: number;
  topics_done: number;
  tasks_total: number;
  tasks_done: number;
}

export interface Chapter {
  id: string;
  title: string;
  order_index: number;
}

export interface Topic {
  id: string;
  chapter_id: string | null;
  title: string;
  order_index: number;
  estimated_minutes: number | null;
  status: TopicStatus;
}

export interface Subject {
  id: string;
  name: string;
  priority: Priority;
  difficulty: Priority;
  color: string;
  target_hours: number | null;
  chapters: Chapter[];
  topics: Topic[];
}

export interface PlannerWeek {
  week_number: number;
  title: string;
  goal: string;
}

export interface PlannerDetail extends PlannerSummary {
  subjects: Subject[];
  weeks: PlannerWeek[];
}

export type DayType = "weekday" | "saturday" | "sunday";

export interface RoutineBlock {
  id: string;
  day_type: DayType;
  start_time: string | null;
  end_time: string | null;
  title: string;
  details: string;
  order_index: number;
}

export interface TaskDetail {
  id: string;
  planner_id: string;
  planner_title: string;
  subject_id: string | null;
  subject: string | null;
  subject_color: string | null;
  topic_id: string | null;
  topic: string | null;
  title: string;
  description: string | null;
  scheduled_date: string;
  start_time: string | null;
  duration_minutes: number;
  priority: Priority;
  status: Task["status"];
}
