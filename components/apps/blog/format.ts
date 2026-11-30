import { format, isThisYear, isToday, isYesterday } from "date-fns";

export function formatBlogDate(iso: string, style: "short" | "long" = "short"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (style === "long") return format(date, "MMMM d, yyyy");
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return isThisYear(date) ? format(date, "MMM d") : format(date, "MMM d, yyyy");
}
