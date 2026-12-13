import test from "node:test";
import assert from "node:assert/strict";
import { holidayForDate } from "./holiday.ts";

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
