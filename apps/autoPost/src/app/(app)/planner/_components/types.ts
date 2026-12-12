export type PlanStatus =
  | "PENDING"
  | "GENERATED"
  | "POSTED"
  | "COMPLETED"
  | "SKIPPED";

export type ContentType = "image_post" | "carousel" | "text_only" | "reel";

export interface PlanItemDTO {
  id: string;
  planId: string;
  topic: string | null;
  goal: string | null;
  description: string | null;
  contentType: string | null;
  caption: string | null;
  hashtags: string[];
  suggestedCTA: string | null;
  scheduledDate: string | null;
  status: PlanStatus;
  generatedPost: { id: string; status: string } | null;
}

export interface ScheduleDay {
  dayOfWeek: number;
  scheduledTime: string;
  timezone: string | null;
  isActive: boolean;
}

export interface AccountDTO {
  id: string;
  platform: string;
  username: string | null;
  displayName: string | null;
  profileImage: string | null;
  schedules: ScheduleDay[];
}

export const CONTENT_TYPE_OPTIONS: { value: ContentType; label: string }[] = [
  { value: "image_post", label: "Image Post" },
  { value: "carousel", label: "Carousel" },
  { value: "text_only", label: "Text Only" },
  { value: "reel", label: "Reel" },
];

export function contentTypeLabel(value: string | null | undefined): string {
  const match = CONTENT_TYPE_OPTIONS.find((o) => o.value === value);
  return match?.label ?? "Image Post";
}

/** Left-border accent + label styling per plan status. */
export const STATUS_STYLE: Record<
  PlanStatus,
  { border: string; label: string; tone: string }
> = {
  PENDING: {
    border: "border-l-blue-500",
    label: "Planned",
    tone: "bg-blue-50 text-blue-700",
  },
  GENERATED: {
    border: "border-l-amber-500",
    label: "Generated",
    tone: "bg-amber-50 text-amber-700",
  },
  POSTED: {
    border: "border-l-green-500",
    label: "Posted",
    tone: "bg-green-50 text-green-700",
  },
  COMPLETED: {
    border: "border-l-green-500",
    label: "Completed",
    tone: "bg-green-50 text-green-700",
  },
  SKIPPED: {
    border: "border-l-gray-400",
    label: "Skipped",
    tone: "bg-gray-100 text-gray-500",
  },
};
