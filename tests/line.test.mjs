import test from "node:test";
import assert from "node:assert/strict";
import { inLineOrder, limit, nextJob, nextUp, room } from "../lib/line.js";

const j = (id, state, since, more) => ({ id, state, since, ...more });

test("problems come before finished forms, oldest first, and put-off ones last", () => {
  const list = [j(1, "ready", 1), j(2, "needs", 5), j(3, "needs", 3), j(4, "needs", 2, { later: 2 }), j(5, "ready", 1, { later: 1 })];
  assert.deepEqual(inLineOrder(list).map((x) => x.id), [3, 2, 1, 5, 4]);
});
test("one you put off isn't pushed at you again while it is alone, and comes back after another", () => {
  const a = j(1, "needs", 1, { later: 1 });
  assert.equal(nextUp([a], 1), null);
  assert.equal(nextUp([a, j(2, "ready", 9)], 1).id, 2);
  assert.equal(nextUp([a], null).id, 1);
  assert.equal(nextUp([]), null);
});
test("a site in use is passed over for the next job elsewhere", () => {
  const list = [{ id: 1, site: "a" }, { id: 2, site: "a" }, { id: 3, site: "b" }];
  assert.equal(nextJob(list, (x) => x.site === "a").id, 3);
  assert.equal(nextJob(list, () => true), null);
});
test("five at once, and never more open than you allowed", () => {
  assert.ok(room({ working: 4, parked: 0, width: 5, cap: 8 }));
  assert.ok(!room({ working: 5, parked: 0, width: 5, cap: 8 }));
  assert.ok(!room({ working: 2, parked: 6, width: 5, cap: 8 }));
  assert.ok(room({ working: 4, parked: 0, width: 5, cap: 3 }), "a smaller cap never blocks the number you asked for");
});
test("limit runs at most n at once, in order, and a failure frees its place", async () => {
  const two = limit(2), log = []; let on = 0, most = 0;
  const job = (n, bad) => two(async () => { most = Math.max(most, ++on); log.push(n); await new Promise((r) => setTimeout(r, 5)); on--; if (bad) throw new Error("x"); return n; });
  const got = await Promise.allSettled([job(1, true), job(2), job(3), job(4)]);
  assert.equal(most, 2); assert.deepEqual(log, [1, 2, 3, 4]);
  assert.deepEqual(got.map((r) => r.status), ["rejected", "fulfilled", "fulfilled", "fulfilled"]);
});
