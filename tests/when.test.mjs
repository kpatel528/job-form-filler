import test from "node:test"; import assert from "node:assert/strict";
import { age, group, hoursAgo, hoursIn, inOrder, within } from "../lib/when.js";
const now = Date.parse("2026-12-24T15:00:00Z"), ago = (h) => new Date(now - h * 36e5).toISOString().replace(":00.000Z", ":07+00:00");
test("jobs fall in the right group", () => {
  assert.deepEqual([1, 23, 25, 71, 73].map((h) => group(ago(h), now)), ["day", "day", "days", "days", "older"]);
  for (const none of [null, "", undefined, "soon"]) assert.equal(group(none, now), "none");
});
test("date-only jobs use midnight UTC without extending the window", () => {
  assert.equal(group("2026-12-23T00:00:00+00:00", now), "days"); assert.equal(group("2026-12-22T00:00:00+00:00", now), "days");
  assert.equal(group("2026-12-21T00:00:00+00:00", now), "older"); assert.equal(group("2026-12-20T00:00:00+00:00", now), "older");
  assert.equal(hoursAgo("2026-12-24T00:00:00+00:00", now), 15);
  assert.match(age("2026-12-23T00:00:00+00:00", now), /23/); assert.equal(age(ago(5), now), "posted 4h ago"); assert.equal(age(null, now), "");
});
test("each filter keeps what it says", () => {
  const kept = (w) => [1, 48, 100, null].filter((h) => within(w, h && ago(h), now));
  assert.deepEqual(kept(""), [1, 48, 100, null]); assert.deepEqual(kept("1"), [1]); assert.deepEqual(kept("3"), [1, 48]); assert.deepEqual(kept("older"), [100, null]);
});
test("your own range in hours or days", () => {
  const kept = (w) => [1, 12, 36, 48, 100, null].filter((h) => within(w, h && ago(h), now));
  assert.deepEqual(kept("6h"), [1]); assert.deepEqual(kept("36h"), [1, 12, 36]); assert.deepEqual(kept("2d"), [1, 12, 36, 48]); assert.deepEqual(kept("2"), kept("48h")); assert.deepEqual(kept("5d"), [1, 12, 36, 48, 100]);
  for (const w of ["h", "0h", "-3d", "1.5d", "abch", "own"]) { assert.equal(hoursIn(w), null, w); assert.equal(kept(w).length, 6, w); }
});
test("newest group first, then Canada, then the best match", () => {
  const j = (id, h, relevance, more) => ({ id, posted_at: h && ago(h), relevance, eligibility: "ok", ...more });
  const list = [j("none", null, 99), j("old", 200, 98), j("mid", 50, 97), j("new-abroad", 2, 96, { international: true }), j("new-low", 2, 60), j("new-high", 20, 80), j("new-unclear", 1, 95, { eligibility: "unclear" })];
  assert.deepEqual(inOrder(list, now).map((x) => x.id), ["new-high", "new-low", "new-unclear", "new-abroad", "mid", "old", "none"]);
});
