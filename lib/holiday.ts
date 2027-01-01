export type Holiday = "christmas" | "new-year" | "none";

export function holidayForDate(date: Date): Holiday {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day <= 30) return "christmas";
  if ((month === 11 && day === 31) || (month === 0 && day === 1)) return "new-year";
  return "none";
}

export function isNewYearFireworksTime(date: Date): boolean {
  return date.getMonth() === 0 && date.getDate() === 1 &&
    date.getHours() === 0 && date.getMinutes() < 5;
}

export function millisecondsUntilNextLocalMidnight(date: Date): number {
  const midnight = new Date(date);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime() - date.getTime();
}

export function millisecondsUntilNextFireworksCheck(date: Date): number {
  if (isNewYearFireworksTime(date)) {
    const end = new Date(date);
    end.setHours(0, 5, 0, 0);
    return end.getTime() - date.getTime();
  }

  if (date.getMonth() === 11 && date.getDate() === 31) {
    return millisecondsUntilNextLocalMidnight(date);
  }

  const next = new Date(date);
  next.setMonth(11, 31);
  next.setHours(24, 0, 0, 0);
  return Math.min(next.getTime() - date.getTime(), 24 * 60 * 60 * 1000);
}
