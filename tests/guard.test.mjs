import assert from "node:assert/strict"; import fs from "node:fs"; import test from "node:test";
import { fromForm, fromUs, mergeAnswers } from "../lib/guard.js";
const root = new URL("../", import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), "utf8");

test("only this extension's code is listened to", () => {
  assert.ok(fromUs({ id: "me" }, "me")); assert.ok(!fromUs({ id: "other" }, "me")); assert.ok(!fromUs(undefined, "me"));
  assert.ok(fromForm({ id: "me", tab: { id: 3 }, url: "https://x.co/a" }, "me"));
  assert.ok(!fromForm({ id: "me", url: "https://x.co/a" }, "me")); assert.ok(!fromForm({ id: "me", tab: { id: 3 }, url: "chrome-extension://me/queue.html" }, "me"));
});
test("remembered answers are merged, checked and kept to a size", () => {
  const s = mergeAnswers([{ q: "Notice period?", a: "2 weeks" }], [{ q: "notice period", a: "3 weeks" }, { q: "Tools", a: "SQL" }, { q: 5, a: "x" }, { q: "Empty", a: " " }, null]);
  assert.deepEqual(s, [{ q: "notice period", a: "3 weeks" }, { q: "Tools", a: "SQL" }]);
  assert.deepEqual(mergeAnswers(s, "junk"), s);
  let many = []; for (let i = 0; i < 7; i++) many = mergeAnswers(many, Array.from({ length: 100 }, (_, n) => ({ q: `q ${i} ${n}`, a: "a" })));
  assert.equal(many.length, 500); assert.equal(many.at(-1).q, "q 6 99");
});
test("code that runs inside a web page never touches the extension's storage or HTML strings", () => {
  for (const f of ["fill.js", "lib/match.js", "lib/page.js", "lib/signin.js"]) assert.ok(!/chrome\.storage|innerHTML|insertAdjacentHTML|\beval\(|new Function/.test(read(f)), f);
});
test("the manifest stays locked down", () => {
  const m = JSON.parse(read("manifest.json")), csp = m.content_security_policy.extension_pages;
  assert.match(csp, /default-src 'none'; script-src 'self';/); assert.ok(!/unsafe-eval|script-src[^;]*(http|unsafe)/.test(csp));
  assert.ok(!m.externally_connectable && !m.web_accessible_resources && !m.content_scripts);
  assert.deepEqual(m.permissions, ["activeTab", "alarms", "contextMenus", "notifications", "scripting", "storage", "tabs"]);
  assert.ok(m.host_permissions.every((h) => /^https:\/\/[^/]*[a-z-]+\.[a-z]+\/\*$/.test(h)));
});
