import test from "node:test"; import assert from "node:assert/strict";
import { parseResume, toYearMonth } from "../lib/resume.js";
test("company-first layout, no links", () => {
  const r = parseResume({ lines: ["ASHA RAO", "Vancouver, BC | asha.rao@example.com | (604) 555-0199 | linkedin.com/in/asharao | github.com/asharao", "EXPERIENCE", "Birch Labs, Vancouver, BC\tMay 2025 - Aug 2025", "Software Engineering Intern", "• Built things for people", "and more things", "Corner Cafe\t06/2023 – Present", "Shift Supervisor", "• Ran the floor", "EDUCATION", "University of Example\tSep 2022 - Apr 2026", "Bachelor of Science in Computer Science, GPA: 3.7/4.0", "SKILLS", "Python"] });
  assert.deepEqual([r.basics.firstName, r.basics.lastName, r.basics.city, r.basics.country, r.basics.phone], ["Asha", "Rao", "Vancouver", "Canada", "(604) 555-0199"]);
  assert.match(r.basics.linkedin, /asharao/); assert.match(r.basics.github, /github\.com\/asharao/);
  assert.equal(r.experience.length, 2);
  assert.deepEqual([r.experience[0].title, r.experience[0].company, r.experience[0].start, r.experience[0].end], ["Software Engineering Intern", "Birch Labs", "2025-05", "2025-08"]);
  assert.match(r.experience[0].description, /people and more things/);
  assert.deepEqual([r.experience[1].company, r.experience[1].start, r.experience[1].current], ["Corner Cafe", "2023-06", true]);
  assert.deepEqual([r.education[0].school, r.education[0].field, r.education[0].end, r.education[0].gpa], ["University of Example", "Computer Science", "2026-04", "3.7"]);
});
test("one-line headings", () => {
  const r = parseResume({ lines: ["Sam Lee", "sam@example.com", "Work Experience", "Data Analyst | Maple Bank | Jan 2024 – Present", "- Made reports", "Research Assistant, Example Lab  2022 - 2023", "- Read papers", "Education", "B.Sc. in Statistics, Example University, Expected May 2027"] });
  assert.deepEqual(r.experience.map((e) => [e.title, e.company]), [["Data Analyst", "Maple Bank"], ["Research Assistant", "Example Lab"]]);
  assert.equal(r.education[0].end, "2027-05");
});
test("never invents a month", () => { assert.equal(toYearMonth("2027"), "2027"); assert.equal(toYearMonth("Summer 2026"), "2026"); assert.equal(toYearMonth("Sept 2025"), "2025-09"); });
test("an unreadable file gives blanks", () => { const r = parseResume({ lines: [] }); assert.equal(r.basics.firstName, ""); assert.deepEqual(r.experience, []); });

test("skills are read as a plain list", () => {
  const r = parseResume({ lines: ["Asha Rao", "SKILLS", "Languages: Python, SQL, C++", "• Tools: Git, Docker,", "Tableau", "EDUCATION", "Example College\t2027"] });
  assert.equal(r.basics.skills, "Python, SQL, C++, Git, Docker, Tableau");
  assert.equal(r.education[0].school, "Example College");
});
