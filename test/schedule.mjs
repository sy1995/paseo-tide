import test from "node:test";
import assert from "node:assert/strict";
import {
  dayOf,
  firstWeekday,
  monthGrid,
  initialWake,
  localStamp,
  wakeLabel,
} from "../shared/schedule.ts";
import { shelf, change } from "../shared/model.ts";

process.env.TZ = "America/New_York";
const now = new Date(2026, 11, 19, 10).getTime();
const minute = 60000,
  day = 1440 * minute;
test("remaining times never round down to zero and expire on the deadline", () => {
  const label = (delta) => wakeLabel(now + delta, now, "en-US");
  assert.equal(wakeLabel(0, now, "en-US"), "");
  assert.equal(label(0), "");
  assert.equal(label(1), "1 min");
  assert.equal(label(30 * minute), "30 min");
  assert.equal(label(120 * minute), "2 H");
  assert.equal(label(125 * minute), "2 H 5 min");
  const m = change({}, "later", now, now + 2 * day);
  assert.equal(shelf({}, m, now + 2 * day - 1), "稍后");
  assert.equal(shelf({}, m, now + 2 * day), "待查看");
});
test("local short weekdays, date order and year boundaries", () => {
  const label = (d, lang) => wakeLabel(now + d * day, now, lang);
  assert.equal(label(2, "en-US"), "2 D · MON");
  assert.equal(label(2, "zh-CN"), "2 D · 周一");
  assert.equal(label(7, "en-US"), "Dec 26");
  assert.equal(label(7, "en-GB"), "26 Dec");
  assert.equal(label(7, "zh-CN"), "12月26日");
  assert.equal(label(14, "zh-CN"), "2027年1月2日");
  assert.equal(label(14, "en-US"), "Jan 2, 2027");
});
test("calendar placement, leap days, initial values and DST", () => {
  assert.equal(firstWeekday("en-US"), 0);
  assert.equal(firstWeekday("en-GB"), 1);
  assert.equal(monthGrid(2024, 1, 1).indexOf(1), 3);
  assert.equal(monthGrid(2024, 1, 0).filter(Boolean).length, 29);
  assert.equal(initialWake(now).getHours(), 9);
  assert.deepEqual(dayOf(initialWake(now)), { year: 2026, month: 11, day: 20 });
  assert.equal(
    initialWake(now, now + 60 * minute).getTime(),
    now + 60 * minute,
  );
  assert.ok(Number.isNaN(localStamp({ year: 2026, month: 1, day: 29 }, 10, 0)));
  assert.ok(Number.isNaN(localStamp({ year: 2026, month: 2, day: 8 }, 2, 30)));
  assert.ok(Number.isNaN(localStamp(dayOf(new Date(now)), 14, 60)));
  assert.equal(
    wakeLabel(+new Date(2026, 2, 9, 9), +new Date(2026, 2, 7, 9), "en-US"),
    "2 D · MON",
  );
});
