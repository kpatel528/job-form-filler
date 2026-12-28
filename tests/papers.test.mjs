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
test("on the next page of a run, the resumes are matched to the job again", async () => {
  const s = await src("fill.js"), page = s.slice(s.indexOf("async function fillPage("), s.indexOf("const BUSY"));
  assert.ok(page.indexOf("resumes = store.resumes") > 0 && page.indexOf("resumes = store.resumes") < page.indexOf("if (auto && listed) sortResumes()"));
});
test("papers go in one by one where the box takes several, and never twice", async () => {
  const s = await src("fill.js"), all = s.slice(s.indexOf("async function attachAll("), s.indexOf("async function downloadAll("));
  assert.match(all, /!x\.papers\.asks\.one && boxFor\("resume"\)\.el\.multiple/); // a posting that wants one PDF still gets one
  assert.ok(all.indexOf("Everything is already attached") < all.indexOf("putSeveral("));
});
