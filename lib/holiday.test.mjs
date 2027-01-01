import test from "node:test";
import assert from "node:assert/strict";
import { holidayForDate, millisecondsUntilNextLocalMidnight } from "./holiday.ts";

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
