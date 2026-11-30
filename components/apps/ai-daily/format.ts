/** Format an edition date (YYYY-MM-DD, already in IST) without shifting it through the viewer's time zone. */
export function formatEditionDate(date: string, style: "short" | "long" = "short"): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "UTC",
    ...(style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : { weekday: "short", day: "numeric", month: "short" }),
  });
}

export function editionDayNumber(date: string): string {
  return String(Number(date.slice(8, 10)));
}
