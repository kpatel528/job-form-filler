import test from "node:test"; import assert from "node:assert/strict"; import { readFile } from "node:fs/promises";
const src = async (f) => (await readFile(new URL(`../${f}`, import.meta.url), "utf8"));
test("papers come only by a resume's number, and only the three known parts", async () => {
  const bg = await src("background.js");
  assert.match(bg, /const papers = .*Number\.isInteger\(id\)/);
  assert.match(bg, /onePaper = async \(m\) => .*replace\(\/\[\^a-z,\]\/g/);
});
test("a box that already holds a file is left alone", async () => {
  const s = await src("fill.js"), put = s.slice(s.indexOf("async function put("), s.indexOf("const needsPapers"));
  assert.ok(put.indexOf("already holds") > 0 && put.indexOf("already holds") < put.indexOf(".click()")); // on those boxes the icon deletes the file
});
