import test from "node:test"; import assert from "node:assert/strict";
await import("../lib/match.js"); const M = globalThis.__jffMatch;
const P = { basics: { firstName: "Asha", lastName: "Rao", email: "asha@example.com", phone: "416-555-0142", city: "Toronto", province: "ON", country: "Canada", linkedin: "https://linkedin.com/in/x" },
  education: [{ school: "Example College", degree: "Bachelor's Degree", field: "Software Engineering", end: "2027-12" }],
  experience: [{ title: "Lead", company: "Energy Capstone", isJob: false, start: "2026-05", current: true }, { title: "Data Intern", company: "Birch Labs", isJob: true, start: "2025-05", end: "2025-09" }],
  answers: { work: { canada: { authorized: "yes", sponsor: "no" }, usa: { authorized: "no", sponsor: "yes" } }, prevEmployed: "no", over18: "yes", relocate: "yes", gender: "Prefer not to say" } };
const key = (l, h) => M.classify(l, h)?.key ?? null;
const ans = (l, title = "Job at Affirm") => { const c = M.classify(l); return c ? M.answer(c, P, { label: l, title }) : null; };

test("names real form labels", () => {
  for (const [l, k] of [["First Name*", "firstName"], ["Prénom", "firstName"], ["Nom de famille", "lastName"], ["Full name ✱", "fullName"], ["Name", "fullName"], ["Email", "email"], ["Adresse e-mail", "email"], ["Phone*", "phone"], ["LinkedIn URL", "linkedin"], ["Location (City)*", "location"], ["Current location", "location"], ["City", "city"], ["Current company", "currentCompany"], ["Preferred First Name", "preferredName"], ["School or University", "school"], ["What province or territory are you located in?", "province"], ["Which U.S. State or Canadian Province do you reside in?*", "province"], ["Quelles sont vos attentes salariales ?", "salary"], ["Pronouns *", "pronouns"], ["How did you first learn about Affirm as an employer? *", "hear"], ["En quelle année prévois-tu avoir terminé tes études? / In what year do you expect to finish your studies?", "gradDate"], ["Veteran Status", "veteran"], ["Country*", "country"]]) assert.equal(key(l), k, l);
});
test("leaves look-alikes alone", () => {
  for (const l of ["Name Pronunciation", "Manager's name", "Reference email", "Emergency contact phone", "Twitter URL", "If yes, please explain", "Tell us about a time you emailed a customer with bad news and how you handled the phone call after it", "Why do you want to work at KOHO?", "Are you not authorized to work in Canada?", "Can you work without requiring sponsorship?", "Have you been convicted of a crime?", "Are you a resident of the province of Quebec?", "Do you have a GitHub?"]) assert.equal(key(l), null, l);
});
test("private fields and promises are never filled", () => {
  for (const l of ["Password", "Social Insurance Number", "SIN", "Date of birth", "Passport number"]) assert.equal(key(l), "secret", l);
  for (const l of ["I agree to the terms and conditions", "I certify that the information is true", "Signature", "By submitting, you accept our privacy policy"]) assert.equal(key(l), "promise", l);
});
test("work rights depend on the country", () => {
  assert.equal(ans("Are you legally authorized to work in Canada?").yesno, true);
  assert.equal(ans("Are you legally authorized to work in the United States?").yesno, false);
  assert.equal(ans("Will you now or in the future require sponsorship to work in the U.S.?").yesno, true);
  assert.equal(ans("Do you require visa sponsorship to work in Canada?").yesno, false);
  assert.equal(ans("Are you authorized to work in the US without sponsorship?").yesno, false);
  assert.equal(ans("Are you authorized to work in Canada without sponsorship?").yesno, true);
  for (const l of ["Are you legally authorized to work in the country of this job?", "Are you authorized to work in the US or Canada?", "Are you authorized to work in Germany?"]) assert.ok(ans(l).why, l);
});
test("previous employment is only about this company", () => {
  assert.equal(ans("Have you previously been employed at Affirm for any length of time?").yesno, false);
  assert.equal(ans("Have you ever worked for this company?").yesno, false);
  assert.ok(ans("Have you previously worked at Birch Labs?", "Analyst at Birch Labs").why);
  for (const l of ["Have you ever worked with Python?", "Have you previously worked in a bank?", "Are you currently employed by any organization?", "Have you ever worked for a competitor?"]) assert.notEqual(ans(l)?.yesno, false, l);
});
test("only picks an option when exactly one fits", () => {
  const c = (o, a, k) => M.choose(o, a, k);
  assert.equal(c(["Yes", "No"], { yesno: false }), 1);
  assert.equal(c(["Oui", "Non"], { yesno: true }), 0);
  assert.equal(c(["Yes", "No", "I require sponsorship"], { yesno: false }, "auth"), -1);
  assert.equal(c(["Yes, with a permit", "Yes, no permit needed", "No"], { yesno: true }), -1);
  assert.equal(c(["United States+1", "Canada+1"], { value: "Canada" }), 1);
  assert.equal(c(["Man", "Woman", "I don't wish to answer"], { value: "Prefer not to say" }), 2);
  assert.equal(c(["2026", "2027", "2028"], { date: "2027-12" }), 1);
  assert.equal(c(["May 2027", "December 2027"], { date: "2027-12" }), 1);
  assert.equal(c(["Associate's Degree", "Bachelor's Degree", "Master's Degree"], { value: "B.Eng" }, "degree"), 1);
  assert.equal(c(["Toronto, Ohio, United States", "Toronto, Ontario, Canada"], { value: "Toronto, Ontario, Canada", city: "Toronto" }), 1);
});
test("jobs exclude school projects; missing dates stay missing", () => {
  assert.equal(M.answer({ key: "company" }, P, { n: 0 }).value, "Birch Labs");
  assert.ok(M.answer({ key: "company" }, P, { n: 1 }).why);
  assert.ok(M.answer({ key: "endMonth" }, { ...P, education: [{ end: "2027" }] }, { n: 0, section: "edu" }).why);
});
test("remembered answers need practically the same question", () => {
  const saved = [{ q: "Do you have a valid driver's licence?", a: "Yes" }, { q: "How many years of Python experience do you have?", a: "2" }, { q: "Are you available for Summer 2027?", a: "Yes" }];
  assert.equal(M.findSaved("Do you have a valid driver's licence? *", saved)?.a, "Yes");
  for (const l of ["How many years of Java experience do you have?", "Are you available for Fall 2027?", "Do you not have a valid driver's licence?"]) assert.equal(M.findSaved(l, saved), null, l);
  assert.equal(M.canRemember("Why do you want to join Figma?"), false); assert.equal(M.canRemember("Password"), false);
  for (const l of ["Are you legally authorized to work in this country?", "Will you need sponsorship?", "Have you ever worked for Affirm?"]) assert.equal(M.canRemember(l), false, l);
});
test("where did you hear: any wording of the question, any wording of the company's site", () => {
  for (const l of ["Where did you get info about this job?", "How did you hear about this opportunity?", "How did you find out about this position?", "Where did you first hear about us?", "How did you first learn about Affirm as an employer?", "Source", "How did you become aware of this role?"]) assert.equal(key(l), "hear", l);
  assert.equal(key("Where did you get your degree?"), null);
  const pick = (o, v) => o[M.choose(o, { value: v || M.answer({ key: "hear" }, { answers: { hear: "Company career website" } }).value }, "hear")];
  assert.equal(pick(["LinkedIn", "Career website", "Referral"]), "Career website");
  assert.equal(pick(["Indeed", "Company Website (Airbnb Careers)", "Third-party website or search engine"]), "Company Website (Airbnb Careers)");
  assert.equal(pick(["Affirm blog", "Affirm’s Career Site", "Built In"]), "Affirm’s Career Site");
  assert.equal(pick(["Career Page", "Referral", "LinkedIn"]), "Career Page");
  assert.equal(pick(["Campus Career Center", "University Career Job Board/Handshake", "Our website", "Other"]), "Our website");
  assert.equal(pick(["Friend", "Internet", "Other"]), "Internet");
  assert.equal(pick(["Career Fair", "Other (please specify)"]), "Other (please specify)");
  assert.equal(pick(["Career website", "LinkedIn"], "LinkedIn"), "LinkedIn");
  assert.equal(pick(["Friend", "Newspaper"]), undefined);
});
const S = { ...P, education: [{ ...P.education[0], gpa: "3.76" }], answers: { ...P.answers, student: "yes", coop: "yes", onsite: "yes", nonCompete: "no", maxMonths: "8", french: "Basic", english: "Fluent", yearOfStudy: "3rd year", returning: "yes", government: "no", backgroundCheck: "yes" } };
const say = (l, ctx = {}) => { const c = M.classify(l); return c ? M.answer(c, S, { label: l, title: "Job at Affirm", ...ctx }) : null; };
test("student and availability questions from real forms", () => {
  for (const [l, want] of [["Are you currently a student?", true], ["Are you currently enrolled in a post-secondary institution?", true], ["Will you be returning to your studies after the internship?", true], ["Are you enrolled in a co-op program?", true], ["Are you able to commit to a 6-month internship?", true], ["Are you available for a 12 month work term?", false], ["Are you available to come into the office 4 days per week?", true], ["Are you currently subject to any non-compete or non-solicitation agreement?", false], ["Are you willing to undergo a background check upon employment?", true], ["Do you currently work for or have you ever worked for a U.S. government entity, either as a contractor or employee?", false], ["Are you at least 18 years of age?", true]]) assert.equal(say(l)?.yesno, want, l);
  assert.equal(say("How many months are you available to participate in an internship?").value, "8 months");
  assert.equal(say("Graduation Year").value, "2027"); assert.equal(say("When is your anticipated Graduation Month?").value, "December");
  for (const l of ["I am unable to work on-site", "Why do you want to work in our office?", "Which office do you prefer?"]) assert.equal(say(l)?.yesno, undefined, l);
});
test("the job's own country answers 'the country where this job is'", () => {
  const l = "Are you legally authorized to work in the country where the job is located?";
  assert.equal(say(l, { country: "canada" }).yesno, true); assert.equal(say(l, { country: "usa" }).yesno, false); assert.ok(say(l).why);
  assert.equal(say("Are you legally authorized to work in the United States?", { country: "canada" }).yesno, false);
});
test("graduation ranges, GPA lists, language levels", () => {
  const d = { date: "2027-12" }, at = (o, a, k) => o[M.choose(o, a, k)];
  assert.equal(at(["Graduated", "Before July 2027", "Sept - Dec 2027", "Jan - April 2028", "2028"], d), "Sept - Dec 2027");
  assert.equal(at(["December 2026 - June 2027", "July 2027 - May 2028", "December 2028 - June 2029"], d), "July 2027 - May 2028");
  assert.equal(at(["Spring 2027", "Fall 2027", "Winter 2028"], d), "Fall 2027");
  assert.equal(at(["Spring/Summer 2027", "Winter 2027"], d), undefined);
  assert.equal(at(["3.9", "3.8", "3.7", "3.6"], { value: "3.76" }, "gpa"), "3.7");
  assert.equal(at(["Below 3.0", "3.0 - 3.49", "3.5 - 4.0"], { value: "3.76" }, "gpa"), "3.5 - 4.0");
  assert.equal(at(["A1 (Beginner): everyday", "B1 (Intermediate): main points", "C2 (Proficient): everything"], { value: "Intermediate" }, "french"), "B1 (Intermediate): main points");
  assert.equal(at(["Yes", "No"], { value: "Basic" }, "french"), undefined); assert.equal(at(["Yes", "No"], { value: "Fluent" }, "english"), "Yes");
  assert.equal(at(["1st year", "2nd year", "3rd year", "4th year"], { value: "3rd year" }, "yearOfStudy"), "3rd year");
});
test("a detail that changes the answer is left to the person", () => {
  for (const l of ["Are you currently enrolled in a PhD program in Computer Science?", "Are you currently enrolled in a Master's degree program?", "Are you able to work full-time in San Francisco from May 24, 2027 - August 13, 2027?", "In which language(s) are you fluent other than English?", "What year did you graduate high school?", "Please confirm whether you are able to attend an on-site final interview at our Shanghai office.", "Do you live in New York or California?"]) assert.equal(key(l), null, l);
  const l = "Are you able to work in person at our office 3 days a week?", home = { ...S, answers: { ...S.answers, relocate: "no" } };
  assert.equal(M.answer(M.classify(l), home, { label: l, places: ["Mississauga, ON"] }).yesno, true);
  assert.ok(M.answer(M.classify(l), home, { label: l, places: ["Shanghai, China"] }).why);
  assert.equal(M.classify("What is your anticipated graduation month and year?").key, "gradDate");
  assert.equal(M.choose(["Fall 2027", "Summer 2027", "Winter 2028"], { value: "Summer 2027" }, "season"), 1);
  assert.equal(M.choose(["Eastern European Time", "Eastern Time (US & Canada)", "Pacific"], { value: "Eastern" }, "timezone"), 1);
});

const N = { ...P, basics: { ...P.basics, skills: "Python, SQL" }, education: [{ school: "Example College", end: "2028-04" }], answers: { ...P.answers, official: "no", officialReferral: "no", auditor: "no", registered: "no", government: "yes", keepOnFile: "yes", commLanguage: "English", gradExact: "2028-04-30", schoolCountry: "Canada", faculty: "Science", termLengths: "4, 8", termPreferred: "8", finalTerm: "no", gradRequired: "yes", rankMatch: "no", advisorName: "Lee Example", advisorEmail: "lee@example.com", commute: "yes" } };
const tell = (l, ctx = {}) => { const c = M.classify(l); return c ? M.answer(c, N, { label: l, title: "Jobs at RBC jobs.rbc.com", ...ctx }) : null; };
test("bank and co-op questions", () => {
  for (const [l, k] of [["Are you or a close family member a government official or politically exposed person?", "official"], ["Were you referred by, or do you have a relationship with, a government official?", "officialReferral"], ["Have you or a family member ever worked for PwC?", "auditor"], ["Are you currently registered with a securities commission or financial regulator?", "registered"], ["Have you ever been employed by a government agency?", "government"],
    ["May we keep your application on file for future openings?", "keepOnFile"], ["Preferred language for communications", "commLanguage"], ["When do you expect to complete your degree program?", "gradDate"], ["In which country is your school located?", "schoolCountry"], ["Faculty", "faculty"], ["Which co-op term lengths are you eligible for?", "termLengths"], ["What is your preferred work term length?", "termPreferred"], ["Is this your final co-op term?", "finalTerm"],
    ["Is this work term required for you to graduate?", "gradRequired"], ["Does your school use a rank and match process?", "rankMatch"], ["Co-op advisor name", "advisorName"], ["Co-op advisor email address", "advisorEmail"], ["Do you live within a commutable distance or are you willing to relocate?", "commute"], ["Have you worked for RBC?", "prevEmployed"], ["Type to Add Skills", "skills"]]) assert.equal(key(l), k, l);
  assert.equal(tell("Have you worked for RBC?").yesno, false);
  assert.equal(tell("Have you or a family member ever worked for PwC?").yesno, false);
  assert.equal(tell("When do you expect to complete your degree program?").exact, "2028-04-30");
  assert.equal(M.choose(["4 months", "8 months", "12 months"], tell("What is your preferred work term length?"), "termPreferred"), 1);
  for (const l of ["What is your preferred programming language?", "Have you worked with Python?"]) assert.ok(!key(l) || tell(l).why, l);
  assert.equal(M.canRemember("Listening"), false);
});
test("skills: only the skill itself, never a neighbour", () => {
  const c = (o, v) => M.choose(o, { value: v }, "skills");
  assert.equal(c(["Python Scripting Tools", "Python (Programming Language)"], "Python"), 1);
  assert.equal(c(["SQL Server", "Structured Query Language (SQL)"], "SQL"), 1);
  assert.equal(c(["JavaScript", "Java Servlets"], "Java"), -1);
  assert.equal(c(["REST API Testing", "REST API"], "REST APIs"), 1);
  assert.equal(c(["Node", "NodeJS"], "Node.js"), 1);
  for (const [o, v] of [["C", "C++"], ["C", "C#"], ["C++", "C"], ["C#", "C"], ["GitHub", "Git"], ["Java", "JavaScript"]]) assert.equal(c([o], v), -1, `${o} is not ${v}`);
  assert.deepEqual(M.wordings("Computer Science (Co-op)", "field"), ["Computer Science (Co-op)", "Computer Science"]);
});

test("BDO's questions", () => {
  const AI = "BDO Canada may use artificial intelligence enabled tools to support certain aspects of the recruitment process. While these tools assist our teams, our use of AI does not replace human decision making. The use of AI is not required for your application to be considered. Do you consent to the use of AI-enabled tools as described above?*";
  for (const [l, k] of [["Are you legally entitled to work in Canada?*", "auth"], ["Do you have a professional designation?", "designation"], ["Have you previously worked for a public accounting firm?*", "accountingFirm"], ["Would you be willing to complete a background security check, including criminal record and references?*", "backgroundCheck"], [AI, "aiTools"], ["What is your preferred language?*", "commLanguage"],
    ["Please indicate your top BDO location(s) (minimum 1, maximum 3) in order of preference. Click here to view our locations.*", "prefLocations"], ["I consent to the use of AI tools", "promise"], ["Have you previously worked for BDO?", "prevEmployed"]]) assert.equal(key(l), k, l);
});
test("resumes are found by company, title or file name, and the page's company comes first", () => {
  const list = [{ name: "a.pdf", company: "Birch Labs", title: "Data Analyst Intern" }, { name: "Asha_RBC_DE.pdf", company: "RBC", title: "Data Engineer" }, { name: "general.pdf" }];
  const names = (q) => M.searchResumes(list, q).map((r) => r.name);
  assert.deepEqual(names("birch data"), ["a.pdf"]); assert.deepEqual(names("DATA"), ["a.pdf", "Asha_RBC_DE.pdf"]); assert.deepEqual(names("general"), ["general.pdf"]);
  assert.deepEqual(names("nothing here"), []); assert.equal(names("  ").length, 3);
  assert.ok(M.fitsPage(list[0], "Data Analyst Intern | Birch Labs careers") > M.fitsPage(list[0], "Cook | birchlabs.example"));
  assert.ok(M.fitsPage(list[1], "Jobs at RBC") > 0); assert.equal(M.fitsPage(list[1], "arbce.example"), 0); assert.equal(M.fitsPage(list[2], "Birch Labs"), 0);
  assert.equal(M.fitsPage({ company: "The Bay" }, "the best jobs"), 0);
});
test("SuccessFactors questions, in English and French", () => {
  const answers = { ...P.answers, coop: "yes", coopTerms: "2", gpaPercent: "82", events: "no", english: "Fluent" }, me = { ...P, answers };
  const say = (l, p = me, more) => { const c = M.classify(l); return c ? M.answer(c, p, { label: l, title: "Example Firm", ...more }) : null; };
  assert.equal(say("What is your Grade Point Average (GPA) as a percentage (%)? / Quelle est votre moyenne pondérée?").value, "82");
  assert.ok(say("What is your Grade Point Average (GPA) as a percentage (%)?", P).why); // a 4-point GPA is never turned into a percentage
  const terms = say("How many co-op/internship terms have you completed to date?");
  assert.equal(M.choose(["0", "1", "2", "3", "4", "5"], terms, "coopTerms"), 2);
  assert.equal(M.choose(["Other", "Yes - for any employer in Canada", "Yes - for my present employer"], say("Are you legally eligible to work in Canada?"), "auth"), 1);
  assert.notEqual(key("Country/Region"), "province");
});
test("a program that isn't on the list falls back in your order", () => {
  const edu = (field, more) => ({ ...P, education: [{ ...P.education[0], field, ...more }] }), f = (p) => { const c = M.classify("Field of Study"); return M.answer(c, p, { label: "Field of Study", title: "x" }); };
  assert.deepEqual(f(edu("Software Engineering")).also, ["Computer Engineering", "Computer Science"]);
  assert.deepEqual(f(edu("Software Engineering", { fieldAlso: "Data Science; Mathematics" })).also, ["Data Science", "Mathematics"]);
  assert.deepEqual(f(edu("History")).also, []); // nothing near is guessed for other programs
  const pick = (list, v) => list[M.choose(list, { value: v }, "field")] ?? null;
  assert.equal(pick(["Computer Science", "Engineering, Software"], "Software Engineering"), "Engineering, Software");
  assert.equal(pick(["Software Engineering Technology", "Civil Engineering"], "Software Engineering"), null);
  assert.equal(pick(["Computer Engineering", "Computer Science"], "Software Engineering"), null);
});
test("a resume is matched to a page that names the job", () => {
  const r = { company: "Example Firm", title: "Analyst Intern, Data & Technology Enablement" };
  assert.ok(M.fitsPage(r, "Career Opportunities", "Career Opportunities Analyst Intern Data Technology Enablement Example Firm") >= 0);
  assert.ok(M.fitsPage(r, "Analyst Intern, Data & Technology Enablement", "") > 0);
  assert.equal(M.fitsPage(r, "Junior Cook", "Junior Cook at Maple Diner"), 0);
});
test("a job's skills come from its resume first, then yours, each once", () => {
  assert.equal(M.skillsFor(["Tableau", "SQL", "REST APIs"], "Python, sql, REST API, C, C++; C#"), "Tableau, SQL, REST APIs, Python, C, C++, C#");
  assert.equal(M.skillsFor([], "Python, SQL"), "Python, SQL"); assert.equal(M.skillsFor(null, ""), "");
  const r = { company: "Northbank", title: "Business Analyst Co-op Intern" };
  assert.ok(M.fitsPage(r, "Data Analyst Co-op Intern northbank.example") < 1.99 && M.fitsPage(r, "Business Analyst Co-op Intern northbank.example") >= 1.99); // another job there lends no skills
});
test("the posting's own number picks between two jobs there with the same title", () => {
  const a = { company: "Northbank", title: "Software Developer Co-op Intern", ref: "R100031568" }, b = { ...a, ref: "R100031602" }, m = { company: "Northbank", title: "Junior Mainframe Developer Co-op Intern", ref: "R100031620" };
  const at = (id) => `Software Developer Co-op Intern northbank.example /job/Toronto/Software-Developer_${id}/apply`;
  assert.ok(M.fitsPage(b, at("R100031602-2")) >= 2.5 && M.fitsPage(a, at("R100031602-2")) <= 1.5 && M.fitsPage(m, at("R100031602-2")) <= 1.5);
  assert.ok(M.fitsPage(a, "Software Developer Co-op Intern northbank.example") >= 1.99); // no number on the page: go by the title
});
test("skills: the site's longer name for the same skill, and its top result", () => {
  const c = (o, v) => M.choose(o, { value: v }, "skills");
  assert.equal(c(["Microsoft Excel", "Microsoft Applications (Excel)", "Excel-DNA", "ExcelToCI"], "EXCEL"), 0);
  for (const [o, v] of [["Microsoft Power BI", "Power BI"], ["Microsoft SQL Server", "MS SQL Server"], ["Microsoft SQL Server", "SQL Server"], ["React.js (Javascript Library)", "React"], ["Express.js", "Express"], ["Amazon Elastic Compute Cloud (EC2)", "AWS EC2"], ["NumPy (Python Package)", "NumPy"]]) assert.equal(c([o], v), 0, `${o} is ${v}`);
  for (const [o, v] of [["Excel-DNA", "Excel"], ["React Native", "React"], ["C++", "C"], ["Microsoft SQL Server", "SQL"], ["GitHub", "Git"]]) assert.equal(c([o], v), -1, `${o} is not ${v}`);
  for (const [o, v] of [["K-Means Clustering", "K-Means"], ["Embedded C Programming", "Embedded C"], ["ETL Tools", "ETL"]]) assert.ok(M.topSkill(o, v), `${o} for ${v}`);
  for (const [o, v] of [["Excel-DNA", "Excel"], ["ExcelToCI", "Excel"], ["JavaScript", "Java"], ["React Native", "React"], ["C Shell", "C"], ["GitHub", "Git"], ["SQL Server Reporting", "SQL"], ["Loading", "Python"]]) assert.ok(!M.topSkill(o, v), `${o} is not ${v}`);
});
test("only the resume for this job counts as this job's", () => {
  const f = (...fits) => M.forThisJob(fits.map((fit) => ({ fit }))).map((r) => r.fit);
  assert.deepEqual(f(1.5, 2.5, 2, 1), [2.5]); assert.deepEqual(f(3, 2.5, 2), [3]); assert.deepEqual(f(2, 1.99, 1.6), [2, 1.99]);
  assert.deepEqual(f(1.6, 1, 0), []); assert.deepEqual(f(), []);
});

test("only plain terms, privacy and truth boxes may be ticked", () => {
  for (const l of ["I agree to the terms and conditions *", "I have read and accept the Privacy Policy", "Yes, I have read and consent to the terms and conditions.", "I acknowledge that I have read the Candidate Privacy Notice", "I certify that the information provided is true and complete",
    "I certify that all information in this application is true, accurate and complete. I understand that false statements may lead to dismissal.", "I consent to the collection and use of my personal information for this application", "By checking this box, you agree to our Terms of Use", "J'accepte les conditions d'utilisation", "J'ai lu la politique de confidentialité"]) assert.equal(M.agreeable(l), true, l);
  for (const l of ["Signature", "I agree", "I have read and understand the above", "I agree to a background check and the terms and conditions", "I agree to the arbitration terms and conditions", "I waive my rights under the terms and conditions", "I agree to receive marketing emails under the privacy policy", "Keep me in your talent community. Privacy policy",
    "I certify that I am legally authorized to work in Canada and this information is true", "I confirm I am a Canadian citizen", "I certify I have 5 years of experience and my information is accurate", "I do not agree to the terms and conditions", "I agree to receive text messages. Terms of service", "Read our privacy policy", "I consent to the use of AI on my personal information",
    "I confirm my SIN is correct and the information is true", "By signing, I certify that the information is true"]) assert.equal(M.agreeable(l), false, l);
  assert.equal(M.agreeable("I agree", "By submitting this form you accept our terms of use."), true);
  assert.equal(M.agreeable("I agree", "I authorize a criminal record check under the privacy policy."), false);
});
test("agreeing picks the one option that agrees", () => {
  const pick = (o) => M.choose(o, { yesno: true, agree: true }, "agree");
  assert.equal(pick(["Select...", "I agree", "I do not agree"]), 1);
  assert.equal(pick(["No", "Yes"]), 1);
  assert.equal(pick(["I don't accept", "I accept"]), 1);
  assert.equal(pick(["Disagree", "Maybe"]), -1);
});
test("work-term questions: work rights with examples, full-time hours, and back to school", () => {
  const Q = "Are you eligible to work in the country or countries in which this position is located?", ask = (l, a, country = "canada") => { const c = M.classify(l); return c && M.answer(c, { answers: a }, { label: l, country }); };
  const work = { work: { canada: { authorized: "yes", sponsor: "no" }, usa: { authorized: "no", sponsor: "yes" } } };
  const eg = `${Q} (i.e. I have a current Canadian, United States, or Australian work permit, I am a permanent resident, or I am a citizen)`;
  assert.equal(ask(eg, work).yesno, true); assert.equal(ask(eg, work, "usa").yesno, false); assert.ok(ask(eg, work, null).why);
  for (const l of [`${Q} (i.e. without sponsorship, as a permanent resident)`, `${Q} (i.e. never needing a permanent permit)`, "Are you a permanent resident authorized to work in Canada?"]) assert.equal(key(l), null, l);
  assert.equal(key("This position requires full-time availability throughout the work term. Are you able to meet this requirement?"), "fullTime");
  for (const l of ["This position requires full-time availability from May 2027. Are you able to meet this requirement?", "This position requires full-time availability. Are you not able to meet this requirement?", "This position requires travel. Are you able to meet this requirement?"]) assert.notEqual(key(l), "fullTime", l);
  const back = "I am currently enrolled as a student in a post-secondary institution and will be returning to school after my work term";
  assert.equal(ask(back, { student: "yes", returning: "yes" }).yesno, true); assert.equal(ask(back, { student: "yes", returning: "no" }).yesno, false); assert.ok(ask(back, { student: "yes" }).why);
  assert.equal(key(back.replace("will be", "will not be")), null);
});
test("an Indigenous identity question uses only your own saved words", () => {
  const l = "Please select the option below which best describes your self-identification as an Indigenous person";
  assert.equal(key(l), "indigenous"); assert.ok(M.answer({ key: "indigenous" }, { answers: {} }).why);
  assert.equal(M.answer({ key: "indigenous" }, { answers: { indigenous: "Prefer not to say" } }).value, "Prefer not to say");
  for (const x of ["Do you have experience working with Indigenous communities?", "Are you comfortable supporting Indigenous clients?"]) assert.equal(key(x), null, x);
});
