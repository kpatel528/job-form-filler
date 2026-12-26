// The guide's links and pictures must lead somewhere, and everything a page loads must be in the store package.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"), there = (f) => existsSync(new URL("../" + f, import.meta.url));
const ids = (f) => new Set([...read(f).matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]));
const PAGES = ["guide.html", "profile.html", "queue.html"];

test("links between the extension's pages lead somewhere", () => {
  for (const page of PAGES) for (const [, file, id] of read(page).matchAll(/href="([\w-]+\.html)?(?:#([\w-]+))?"/g)) {
    const to = file || page;
    assert.ok(there(to), `${page} links to ${to}`);
    if (id) assert.ok(ids(to).has(id), `${page} links to ${to}#${id}`);
  }
});
test("every file a page loads exists and is packaged", () => {
  const packed = [...read("tools/package.mjs").matchAll(/"([\w.-]+)"/g)].map((m) => m[1]);
  for (const page of PAGES) for (const [, f] of read(page).matchAll(/(?:src|<link[^>]*href)="([^"#]+)"/g)) {
    assert.ok(there(f), `${page} loads ${f}`);
    assert.ok(packed.includes(f.split("/")[0]), `${f} is in the package`);
  }
});
