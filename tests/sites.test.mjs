import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { BOARDS, canSignIn, countryOf, isBanned, isBoard, otherJob } from "../lib/sites.js";
test("boards are recognised by host, not by text in the link", () => {
  for (const u of ["https://ca.linkedin.com/jobs/1", "https://jobright.ai/x", "https://csjobs.ca/a", "https://www.indeed.com/v"]) assert.ok(isBanned(u) && isBoard(u), u);
  assert.ok(isBoard("https://www.glassdoor.ca/x") && !isBanned("https://www.glassdoor.ca/x"));
  for (const u of ["https://jobs.lever.co/a?source=linkedin.com", "https://notlinkedin.com/x", "https://boards.greenhouse.io/indeed", ""]) assert.ok(!isBoard(u), u);
});
test("a job's country is only named when every place agrees", () => {
  assert.equal(countryOf(["Toronto, ON"]), "canada"); assert.equal(countryOf(["Montréal, Quebec", "Calgary, AB, Canada"]), "canada");
  assert.equal(countryOf(["Austin, TX", "Remote, USA"]), "usa");
  for (const p of [[], ["Remote"], ["Toronto, ON", "New York, NY"], ["London, United Kingdom"], ["Toronto, ON", "Remote"]]) assert.equal(countryOf(p), "", p.join());
});
// The promise that matters most: the run may press Apply and Next, and nothing that sends an application.
globalThis.location = { hostname: "example.com" }; await import("../lib/page.js"); const P = globalThis.__jrPage;
test("no submit wording ever counts as Next or Apply-and-continue", () => {
  for (const t of ["Submit", "Submit application", "Submit my application", "Send application", "Finish", "Complete application", "Confirm and submit", "Review and submit", "Finish and submit", "Soumettre", "Envoyer ma candidature", "Save and submit", "Agree and submit", "Submit and continue"]) {
    assert.ok(!P.NEXT.test(t), "next: " + t); assert.ok(!P.APPLY.some((r) => r.test(t)), "apply: " + t);
  }
  for (const t of ["Next", "Continue", "Save and Continue", "Save & Continue", "Next step", "Review"]) assert.ok(P.NEXT.test(t), t);
  for (const t of ["Apply with LinkedIn", "Easy Apply", "Apply with Indeed", "Autofill with resume"]) assert.ok(!P.APPLY.some((r) => r.test(t)) || P.NOT.test(t), t);
});
test("closed and finished pages are told apart from open ones", () => {
  for (const t of ["This job is no longer available", "The job you are looking for is no longer open.", "Sorry, this position has been filled.", "We are no longer accepting applications", "The page you are looking for doesn't exist.", "Job not found"]) assert.ok(P.CLOSED.test(t), t);
  for (const t of ["Applications are reviewed weekly", "This position reports to the CTO", "Data Intern at Acme", "Applications close January 5"]) assert.ok(!P.CLOSED.test(t), t);
  for (const t of ["Thank you for applying!", "Your application has been submitted", "We've received your application", "Thank you for submitting your application", "Application submitted", "Your application was successfully submitted.", "You've applied", "Merci d'avoir postule"]) assert.ok(P.DONE.test(t), t);
  for (const t of ["Thank you for your interest", "Submit your application", "Start your application", "Thank you for your interest in joining Birch Labs", "Once your application has been submitted, you can't change it", "If your application is received after Friday", "Your application is complete", "Application not submitted"]) assert.ok(!P.DONE.test(t), t);
});
test("the board list matches Job Radar's", { skip: !fs.existsSync("../job-radar/app/direct.py") }, () => {
  const py = fs.readFileSync("../job-radar/app/direct.py", "utf8").match(/BOARDS\s*=\s*[[(]([^\])]*)[\])]/)[1].match(/"[^"]+"/g).map((x) => x.slice(1, -1));
  assert.deepEqual([...BOARDS].sort(), py.sort());
});

test("the saved password only ever goes to known application systems, over https", () => {
  for (const u of ["https://bdo.wd3.myworkdayjobs.com/BDO/login", "https://careers-x.icims.com/jobs/login"]) assert.ok(canSignIn(u), u);
  for (const u of ["http://bdo.wd3.myworkdayjobs.com/x", "https://myworkdayjobs.com.evil.example/x", "https://evil.example/?u=myworkdayjobs.com", "https://notmyworkdayjobs.com/", "https://jobs.rbc.com/", ""]) assert.ok(!canSignIn(u), u);
});
test("only wording that opens the rest of a description counts as Show more", () => {
  for (const t of ["Show more", "Read more", "See more...", "Show more ▾", "View full job description", "Read the full description", "Expand description", "Continue reading", "Voir plus", "+ Show more"]) assert.ok(P.MORE.test(t), t);
  for (const t of ["Show less", "See all jobs", "Show more jobs", "View all", "More", "Learn more", "Apply now", "Submit", "Next", "Load more results", "Read more reviews", "Continue"]) assert.ok(!P.MORE.test(t), t);
});
test("a page with another job's number is never taken for this job's", () => {
  const w = "https://northbank.wd3.myworkdayjobs.com/en-US/Campus/job/Toronto/", mine = w + "Trade-Desk-Support-Analyst----4-Months_R100031609-2";
  assert.ok(otherJob(mine, w + "Business-Analyst----4-Months_R100031168-1/apply/applyManually"));
  for (const u of [mine + "/apply", mine.replace("-2", ""), mine.replace("-2", "-3"), "https://northbank.wd3.myworkdayjobs.com/en-US/Campus/userHome", "https://northbank.wd3.myworkdayjobs.com/login?x=1", ""]) assert.ok(!otherJob(mine, u), u);
  assert.ok(!otherJob("https://jobs.lever.co/acme/1", w + "X_R100031168")); // no number to go by
});
test("only you take a job off the list", () => {
  const q = fs.readFileSync(new URL("../queue.js", import.meta.url), "utf8");
  const closes = q.split("\n").filter((l) => /"closed"/.test(l) && /\b(record|set|unsure)\(/.test(l));
  assert.ok(closes.length === 2 && closes.some((l) => l.startsWith("const expired =")) && closes.some((l) => l.startsWith("const set =")), closes.join("\n")); // the Already expired button, and what it calls
});
