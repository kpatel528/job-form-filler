// Offline only: made-up application pages in the style of SAP SuccessFactors, filled for a made-up person. Nothing leaves this machine.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, ".."), code = process.env.EXT || root; // EXT: try the same pages on another copy of the extension
(async () => {
  const browser = await chromium.launch();
  const open = async (query, opts, more) => {
    const page = await browser.newPage();
    await page.route("**/*", (r) => {
      const file = new URL(r.request().url()).pathname, from = file.startsWith("/tests/") ? root : code, full = path.join(from, file);
      return fs.existsSync(full) ? r.fulfill({ contentType: file.endsWith(".js") ? "text/javascript" : "text/html", body: fs.readFileSync(full) }) : r.fulfill({ status: 404, body: "" });
    });
    await page.goto(`https://forms.example.test/tests/pages/sections.html?open=1${query}`);
    const out = await page.evaluate(([o, m]) => go(o, m), [opts, more]);
    await page.close();
    return out;
  };
  const auto = { auto: true, country: "canada", places: ["Toronto, ON"] }, said = { fullTime: "yes", student: "yes", returning: "yes" };
  const jobs = [{ title: "Data Intern", company: "Birch Labs", location: "Toronto, ON", isJob: true, start: "2026-05", end: "2026-08" }, { title: "Cashier", company: "Corner Shop", isJob: true, start: "2025-05" }, { title: "Lead", company: "School Project", isJob: false }];
  const has = (out, words) => out.r.needs.some((x) => x.includes(words));
  try {
    const [full, bare, leaving, unknown, old, named, beside, whole, used, own, two] = await Promise.all([
      open("&form=work", auto, { answers: { ...said, indigenous: "Not Indigenous", gender: "Prefer not to say" } }),
      open("&form=work", auto),
      open("&form=work", auto, { answers: { ...said, returning: "no" } }),
      open("&form=work", { ...auto, country: undefined }, { answers: said }),
      open("", auto),
      open("&form=work&star=named", auto),
      open("&form=work&star=beside", auto),
      open("&form=work&group=1&one-section=1&rows=1", auto, { answers: { ...said, indigenous: "Not Indigenous", gender: "Prefer not to say" }, experience: jobs }),
      open("&form=work&rows=used", auto, { answers: said, experience: jobs }),
      open("&form=work", {}, { answers: said, about: { country: "canada", places: ["Toronto, ON"], source: "" } }),
      open("&form=work&rows=1", auto, { experience: jobs.slice(2) }),
    ]);
    const v = (o, ...k) => k.map((x) => o.values[x]);
    assert.deepEqual(v(full, "firstName", "auth", "full", "back", "indigenous", "gender"), ["Asha", "Yes", "Yes", "Yes", "Not Indigenous", "Prefer not to say"]);
    // Everything required that has no saved answer is listed, and the signature is always left.
    for (const o of [full, bare, named, beside]) for (const words of ["How did you hear", "visible minority", "enter your full name"]) assert.ok(has(o, words), words);
    for (const words of ["gender", "Indigen", "full-time availability", "enrolled as a student"]) for (const o of [bare, named, beside]) assert.ok(has(o, words), words);
    for (const o of [full, named, beside]) assert.ok(!has(o, "If other")); // no star, so not counted
    assert.deepEqual(v(bare, "gender", "indigenous", "minority", "full", "back", "signed", "hear"), Array(7).fill(undefined));
    assert.equal(leaving.values.back, "No");
    assert.equal(unknown.values.auth, undefined); assert.ok(has(unknown, "eligible to work"));
    assert.equal(old.values.lastName, "Rao"); assert.equal(old.values.coop, "Yes / Oui");
    // A section that is itself a group: its lists and name box are read like any others.
    assert.deepEqual(v(whole, "auth", "full", "back", "gender", "indigenous"), ["Yes", "Yes", "Yes", "Prefer not to say", "Not Indigenous"]);
    for (const words of ["visible minority", "enter your full name"]) assert.ok(has(whole, words), words);
    // One entry for each real job and each school, in order, and nothing added where the site already has one.
    assert.deepEqual(v(whole, "company1", "title1", "company2", "title2", "company3", "school1", "degree1", "major1"), ["Birch Labs", "Data Intern", "Corner Shop", "Cashier", undefined, "Example College", "Bachelor's Degree", "Software Engineering"]);
    assert.equal(whole.added, 3); assert.equal(used.added, 0); assert.equal(two.added, 1); assert.equal(two.values.company1, undefined);
    // Opened by yourself: the job's country comes from the resume built for exactly this job.
    assert.equal(own.values.auth, "Yes");
    for (const o of [full, bare, leaving, unknown, old, named, beside, whole, used, own, two]) assert.equal(o.submitted, 0);
    console.log("work-term form passed:", full.r.filled, "filled,", full.r.needs.length, "left with every answer saved;", bare.r.needs.length, "left without");
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
