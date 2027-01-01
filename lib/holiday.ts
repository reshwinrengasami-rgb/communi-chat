export type Holiday = "christmas" | "new-year" | "none";

export function holidayForDate(date: Date): Holiday {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day <= 30) return "christmas";
  if ((month === 11 && day === 31) || (month === 0 && day === 1)) return "new-year";
  return "none";

export function millisecondsUntilNextLocalMidnight(date: Date): number {
  const midnight = new Date(date);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime() - date.getTime();
}
}
