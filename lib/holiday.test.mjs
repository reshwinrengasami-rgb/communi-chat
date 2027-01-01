import test from "node:test";
import assert from "node:assert/strict";
import { holidayForDate, isNewYearFireworksTime, millisecondsUntilNextFireworksCheck, millisecondsUntilNextLocalMidnight } from "./holiday.ts";

test("holiday features follow the local calendar each year", () => {
  for (const year of [2026, 2027]) {
    assert.equal(holidayForDate(new Date(year, 10, 30)), "none");
    assert.equal(holidayForDate(new Date(year, 11, 1)), "christmas");
    assert.equal(holidayForDate(new Date(year, 11, 30)), "christmas");
    assert.equal(holidayForDate(new Date(year, 11, 31)), "new-year");
    assert.equal(holidayForDate(new Date(year + 1, 0, 1)), "new-year");
    assert.equal(holidayForDate(new Date(year + 1, 0, 2)), "none");
  }
});

test("holiday updates are scheduled for the next local midnight", () => {
  assert.equal(millisecondsUntilNextLocalMidnight(new Date(2026, 11, 31, 23, 59, 59, 999)), 1);
  assert.equal(millisecondsUntilNextLocalMidnight(new Date(2027, 0, 1, 0, 0, 0, 0)), 24 * 60 * 60 * 1000);
  assert.equal(millisecondsUntilNextLocalMidnight(new Date(2026, 11, 31, 12, 0, 0, 0)), 12 * 60 * 60 * 1000);
});

test("fireworks run only for the first five minutes of each local New Year", () => {
  for (const year of [2026, 2027]) {
    assert.equal(isNewYearFireworksTime(new Date(year, 11, 31, 23, 59, 59, 999)), false);
    assert.equal(isNewYearFireworksTime(new Date(year + 1, 0, 1, 0, 0, 0, 0)), true);
    assert.equal(isNewYearFireworksTime(new Date(year + 1, 0, 1, 0, 4, 59, 999)), true);
    assert.equal(isNewYearFireworksTime(new Date(year + 1, 0, 1, 0, 5, 0, 0)), false);
    assert.equal(isNewYearFireworksTime(new Date(year + 1, 0, 1, 12)), false);
    assert.equal(isNewYearFireworksTime(new Date(year + 1, 0, 2, 0)), false);
  }
});

test("fireworks updates are scheduled at midnight and at the end of the five-minute window", () => {
  const minute = 60 * 1000;
  assert.equal(millisecondsUntilNextFireworksCheck(new Date(2026, 11, 31, 23, 59, 59, 999)), 1);
  assert.equal(millisecondsUntilNextFireworksCheck(new Date(2027, 0, 1, 0, 0, 0, 0)), 5 * minute);
  assert.equal(millisecondsUntilNextFireworksCheck(new Date(2027, 0, 1, 0, 4, 59, 999)), 1);
  assert.equal(millisecondsUntilNextFireworksCheck(new Date(2027, 0, 1, 0, 5, 0, 0)), 24 * 60 * minute);
  assert.equal(millisecondsUntilNextFireworksCheck(new Date(2027, 5, 1)), 24 * 60 * minute);
});
