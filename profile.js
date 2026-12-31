import { readResume } from "./lib/readfile.js";
import { parseResume } from "./lib/resume.js";
import { api, cleanUrl, radar, MAC, connectionKey } from "./lib/radar.js";

const $ = (s) => document.querySelector(s);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const YM = "YYYY-MM, or just the year";
const YN = [["", "Not set"], ["yes", "Yes"], ["no", "No"]];
const FIELDS = {
  basics: [["firstName", "First name"], ["lastName", "Last name"], ["preferredName", "Preferred name, if different"], ["email", "Email", "email"], ["phone", "Phone", "tel"], ["street", "Street address"], ["city", "City"], ["province", "Province or state"], ["postal", "Postal code"], ["country", "Country"], ["linkedin", "LinkedIn link", "url"], ["github", "GitHub link", "url"], ["website", "Website or portfolio", "url"], ["skills", "Skills, separated by commas (a job's own resume comes first)", "area"], ["currentTitle", "Current job title"], ["currentCompany", "Current company"]],
  education: [["school", "School"], ["degree", "Degree"], ["field", "Field of study"], ["fieldAlso", "If a form's list doesn't have it, try these, in order"], ["gpa", "GPA"], ["start", "Started", "ym"], ["end", "Graduation, or expected", "ym"]],
  experience: [["title", "Title"], ["company", "Company"], ["location", "Location"], ["start", "Started", "ym"], ["end", "Ended", "ym"], ["description", "What you did", "area"], ["current", "I still work here", "check"], ["isJob", "This was a job, not a school or personal project", "check"]],
  common: [["hear", "Where did you hear about this job?", "hear"], ["startDate", "Earliest start date (2027-05-03 works best)"], ["salary", "Salary expectation"], ["notice", "Notice period"], ["english", "English level", "level"], ["french", "French level", "level"], ["commLanguage", "Language you want employers to write to you in", "lang"], ["timezone", "Your time zone", "zone"], ["over18", "At least 18 years old?", "yn"], ["prevEmployed", "Worked before at the companies you're applying to?", "yn"], ["employed", "Employed at the moment?", "yn"], ["internBefore", "Already finished an internship or co-op?", "yn"], ["events", "Been to events run by the companies you apply to?", "yn"], ["offers", "Any offer deadlines employers should know about?", "yn"], ["sms", "Happy to get text messages about your application?", "yn"], ["aiTools", "OK with employers using AI tools to help review your application?", "yn"], ["keepOnFile", "May employers keep your application on file for other jobs?", "yn"]],
  school: [["student", "Currently a student?", "yn"], ["yearOfStudy", "Year of study", "year"], ["returning", "Going back to school after an internship?", "yn"], ["coop", "In an official co-op program?", "yn"], ["coopTerms", "Co-op or internship terms finished so far, as a number", "count"], ["gpaPercent", "Your average as a percentage, for forms that ask for %"], ["maxMonths", "Longest internship you can do, in months"], ["season", "Internship term you want, such as Summer 2027"], ["gradExact", "Exact graduation date (YYYY-MM-DD), for forms that need a day", "day"], ["schoolCountry", "Country your school is in"], ["faculty", "Your faculty, such as Science or Engineering"], ["termLengths", "Co-op lengths you're eligible for, in months, such as 4, 8"], ["termPreferred", "Co-op length you'd prefer, in months"], ["finalTerm", "Is this your final co-op or work term?", "yn"], ["gradRequired", "Do you need the work term to graduate?", "yn"], ["rankMatch", "Does your school use a rank and match process?", "yn"], ["advisorName", "Co-op advisor's name"], ["advisorEmail", "Co-op advisor's email", "email"]],
  arrange: [["relocate", "Willing to relocate?", "yn"], ["jobCategory", "Kind of work you want, such as Information Technology"], ["jobLevel", "Job level you want, such as Internship or Entry level"], ["yearsExperience", "Years of paid work so far, as a number (blank: worked out from your jobs)", "count"], ["prefLocations", "Cities you'd most like to work in, in order"], ["onsite", "Able to work in the office or hybrid?", "yn"], ["commute", "Live within commuting distance, or will move there?", "yn"], ["fullTime", "Able to work full-time hours?", "yn"], ["weekends", "Available evenings and weekends?", "yn"], ["travel", "Willing to travel for work?", "yn"], ["driver", "Have a valid driver's licence and a way to drive?", "yn"]],
  legal: [["backgroundCheck", "Willing to have a background check?", "yn"], ["nonCompete", "Bound by a non-compete or similar agreement?", "yn"], ["relatives", "Relatives or close friends at the companies you apply to?", "yn"], ["government", "Work, or ever worked, for a government?", "yn"], ["official", "Are you or a close family member a government official or politically exposed person?", "yn"], ["officialReferral", "Referred by, or connected to, a government official for this job?", "yn"], ["accountingFirm", "Ever worked for a public accounting firm?", "yn"], ["designation", "Do you have a professional designation, such as CPA?", "yn"], ["auditor", "Have you or close family ever worked for PwC?", "yn"], ["registered", "Registered or licensed with a financial regulator?", "yn"], ["conflict", "Do you or close family have a conflict of interest with the companies you apply to, their staff or their customers?", "yn"], ["otherWork", "Other work, business or volunteering you'd keep doing alongside the job?", "yn"], ["minEducation", "Do you meet the minimum education of the jobs you apply to?", "yn"], ["minLanguage", "Do you meet their minimum language requirements?", "yn"], ["understandHours", "Do you understand their hours and working arrangements?", "yn"]],
  personal: [["pronouns", "Pronouns"], ["gender", "Gender"], ["race", "Race or ethnicity"], ["hispanic", "Hispanic or Latino"], ["indigenous", "Indigenous identity"], ["orientation", "Sexual orientation"], ["veteran", "Veteran status"], ["disability", "Disability"]],
  status: [["authTwoYears", "Allowed to work in Canada for at least the next two years?", "yn"], ["workStatus", "Your work status in words, for forms that ask which permit you hold"]],
};
let data = { profile: {}, resumes: [], saved: [] };

let timer;
function toast(t) { $("#toast").textContent = t; $("#toast").classList.add("on"); clearTimeout(timer); timer = setTimeout(() => $("#toast").classList.remove("on"), 1800); }
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.activeScope) location.reload();
});
async function save() {
  try { await chrome.storage.local.set(data); toast("Saved"); } catch (e) { toast("Couldn't save: " + e.message); }
}

function control([key, label, type], obj) {
  const set = (v) => { obj[key] = v; save(); };
  if (type === "check") return h("label", { className: "check" }, h("input", { type: "checkbox", checked: !!obj[key], onchange: (e) => set(e.target.checked) }), label);
  let el;
  if (type === "yn") { el = h("select", {}, ...YN.map(([v, t]) => h("option", { value: v, textContent: t }))); el.value = obj[key] || ""; }
  else if (type === "area") el = h("textarea", { value: obj[key] || "" });
  else el = h("input", { type: ["email", "tel", "url"].includes(type) ? type : "text", value: obj[key] || "", placeholder: type === "ym" ? YM : "" });
  if (["hear", "level", "year", "zone", "lang"].includes(type)) el.setAttribute("list", type + "-list");
  if (key === "hear") el.placeholder = "Leave blank to use a known posting source";
  if (key === "fieldAlso") el.placeholder = /software engineering/i.test(obj.field || "") ? "Computer Engineering, Computer Science" : "";
  if (type === "count" || key === "maxMonths") el.inputMode = "numeric";
  el.onchange = () => {
    const v = el.value.trim();
    if (type === "ym" && v && !/^\d{4}(-(0[1-9]|1[0-2]))?$/.test(v)) { el.setCustomValidity(`Use ${YM}`); el.reportValidity(); return; }
    if (type === "day" && v && !(/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)))) { el.setCustomValidity("Use YYYY-MM-DD"); el.reportValidity(); return; }
    if (type === "count" && v && !/^\d{1,2}$/.test(v)) { el.setCustomValidity("Use a number, such as 2"); el.reportValidity(); return; }
    el.setCustomValidity("");
    set(v);
  };
  return h("label", { className: type === "area" ? "wide" : "" }, label, el);
}

function draw() {
  const p = data.profile;
  $("#agree").checked = !!p.agree; $("#cookies").checked = p.cookies !== false;
  p.basics ??= {}; p.education ??= []; p.experience ??= []; p.answers ??= {}; p.answers.work ??= {};
  $("#basics").replaceChildren(...FIELDS.basics.map((f) => control(f, p.basics)));
  const asked = ["common", "school", "arrange", "legal", "personal", "status"].flatMap((k) => FIELDS[k].map(([x]) => x)), left = asked.filter((x) => !p.answers[x]).length;
  const empty = (k) => FIELDS[k].filter(([x]) => !p.answers[x]).length;
  $("#pbar").max = asked.length; $("#pbar").value = asked.length - left;
  // The menu says how many questions are still open in each section.
  const open = { "s-q-common": empty("common"), "s-q-school": empty("school"), "s-q-arrange": empty("arrange"), "s-q-legal": empty("legal"), "s-q-personal": empty("personal"),
    "s-about": FIELDS.basics.filter(([x]) => ["firstName", "lastName", "email", "phone", "street", "city"].includes(x) && !p.basics[x]).length, "s-edu": p.education.length ? 0 : 1, "s-exp": p.experience.length ? 0 : 1 };
  $("#toc").replaceChildren(...[...document.querySelectorAll("section")].map((x) => h("a", { href: "#" + x.id }, x.querySelector("h2").textContent, ...(open[x.id] ? [h("span", { className: "left", textContent: open[x.id], title: `${open[x.id]} still blank` })] : []))));
  $("#progress").textContent = left ? `${asked.length - left} of ${asked.length} questions answered.` : "Every question is answered.";
  for (const k of ["common", "school", "arrange", "legal", "personal", "status"]) $("#" + k).replaceChildren(...FIELDS[k].map((f) => control(f, p.answers)));
  const own = data.resumes.filter((r) => !r.job).at(-1);
  if (own) $("#basics").append(h("div", { className: "wide" }, h("button", { type: "button", textContent: `Take skills from ${own.name}`, onclick: async () => {
    try { const s = parseResume(await readResume(fileOf(own))).basics.skills; if (!s) return toast("I couldn't find a skills section in it"); p.basics.skills = s; await save(); draw(); } catch (e) { toast(e.message); }
  } })));
  const only = $("#only").checked;
  for (const k of ["common", "school", "arrange", "legal", "personal"]) {
    if (only) [...$("#" + k).children].forEach((el, i) => { el.hidden = !!p.answers[FIELDS[k][i][0]]; });
    $("#s-q-" + k).hidden = only && !empty(k);
  }
  $("#personal").querySelectorAll("input").forEach((e) => e.setAttribute("list", "decline"));
  for (const k of ["education", "experience"]) $("#" + k).replaceChildren(...p[k].map((item, i) => h("div", { className: "entry" }, h("div", { className: "grid" }, ...FIELDS[k].map((f) => control(f, item))), h("button", { type: "button", textContent: "Remove", onclick: () => { p[k].splice(i, 1); save(); draw(); } }))));
  $("#work").replaceChildren(...[["canada", "Canada"], ["usa", "United States"], ["other", "Anywhere else"]].map(([c, name]) => {
    const w = (p.answers.work[c] ??= {});
    const cell = (k, label) => { const s = h("select", { ariaLabel: `${name}: ${label}`, onchange: () => { w[k] = s.value; save(); } }, ...YN.map(([v, t]) => h("option", { value: v, textContent: t }))); s.value = w[k] || ""; return h("td", {}, s); };
    return h("tr", {}, h("th", { scope: "row", textContent: name }), cell("authorized", "allowed to work"), cell("sponsor", "needs sponsorship"));
  }));
  $("#resumes").replaceChildren(...data.resumes.map((r, i) => [r, i]).filter(([r]) => !r.job).map(([r, i]) => h("li", {}, h("span", { textContent: r.name }), h("div", {},
    h("button", { type: "button", textContent: "Read details again", onclick: () => reread(r) }),
    h("button", { type: "button", textContent: "Remove", onclick: () => { data.resumes.splice(i, 1); save(); draw(); } })))));
  $("#saved").replaceChildren(...(data.saved.length ? data.saved.map((s, i) => h("li", {}, h("span", {}, h("strong", { textContent: s.q }), h("br"), s.a), h("div", {}, h("button", { type: "button", textContent: "Forget", onclick: () => { data.saved.splice(i, 1); save(); draw(); } })))) : [h("li", { textContent: "None yet." })]));
}

async function useDetails(file, replace) {
  const got = parseResume(await readResume(file)), p = data.profile;
  for (const [k, v] of Object.entries(got.basics)) if (v && (replace || !p.basics[k])) p.basics[k] = v;
  for (const k of ["education", "experience"]) if (got[k].length && (replace || !p[k].length)) p[k] = got[k];
  const missing = [["phone", "phone number"], ["street", "street address"], ["email", "email"], ["city", "city"]].filter(([k]) => !p.basics[k]).map(([, t]) => t);
  if (!got.basics.firstName && !got.education.length && !got.experience.length) return "I couldn't read details from this file. If it's a scan or a picture, type your details below instead.";
  return `Read ${got.education.length} school and ${got.experience.length} experience entries. Please check them below.${missing.length ? ` Not on your resume: ${missing.join(", ")}.` : ""}`;
}
const fileOf = (r) => new File([Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0))], r.name);
async function reread(r) {
  if (!confirm("Replace your education, experience and contact details with what this resume says?")) return;
  $("#read").textContent = await useDetails(fileOf(r), true);
  await save(); draw();
}

$("#file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2e6) throw new Error("That file is over 2 MB. Please use a smaller one.");
    $("#read").textContent = "Reading…";
    const first = !data.profile.basics.firstName, msg = first ? await useDetails(file, false) : `Added ${file.name}. Your details below were not changed.`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    data.resumes = [...data.resumes.filter((r) => r.name !== file.name), { name: file.name, type: file.type, data: btoa(bin) }];
    await save(); draw();
    $("#read").textContent = msg;
  } catch (err) { $("#read").textContent = err.message; }
  e.target.value = "";
};
document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => { data.profile[b.dataset.add].push(b.dataset.add === "experience" ? { isJob: true } : {}); draw(); }));
$("#wipe").onclick = async () => { if (!confirm("Delete your details, resumes and remembered answers? This can't be undone.")) return; await chrome.storage.session.clear(); await chrome.storage.local.clear(); data = { profile: {}, resumes: [], saved: [] }; draw(); connection(); signin(); toast("Deleted"); };

// Answers remembered on a form in another tab show up here, and aren't overwritten by this page.
chrome.storage.onChanged.addListener((c) => { if (c.saved?.newValue && JSON.stringify(c.saved.newValue) !== JSON.stringify(data.saved)) { data.saved = c.saved.newValue; draw(); }
  if (c.resumes?.newValue && c.resumes.newValue.map((r) => `${r.job}|${r.name}|${r.data.length}`).join() !== data.resumes.map((r) => `${r.job}|${r.name}|${r.data.length}`).join()) { data.resumes = c.resumes.newValue; draw(); } });
$("#only").onchange = draw;
$("#agree").onchange = (e) => { data.profile.agree = e.target.checked; save(); };
$("#cookies").onchange = (e) => { data.profile.cookies = e.target.checked; save(); };
$("#qa-add").onclick = () => {
  const q = $("#q-new").value.trim(), a = $("#a-new").value.trim();
  if (!q || !a) return toast("Fill in both boxes");
  if (!globalThis.__jffMatch.canRemember(q)) return toast("That kind of question is always left for you on the form");
  data.saved = [...data.saved.filter((s) => s.q !== q), { q, a }]; $("#q-new").value = $("#a-new").value = ""; save(); draw();
};

// ---------- Job Radar ----------
async function built() {
  let list = [], why = "";
  if (!(await radar()).key) why = "Connect Job Radar above to see them.";
  else try { list = (await api("resumes")).resumes; } catch (e) { why = e.message; }
  $("#built-n").textContent = why || (list.length ? `${list.length} built, newest first. All of them can be picked on a form.` : "None built yet.");
  $("#built").replaceChildren(...list.map((r) => h("li", {}, h("span", {}, h("strong", { textContent: r.company || r.name }), r.title ? ` · ${r.title}` : "", h("small", { textContent: `${r.name} · ${new Date(r.at).toLocaleDateString([], { month: "short", day: "numeric" })}` })),
    h("div", {}, h("button", { type: "button", textContent: "Open", onclick: async () => {
      try { const u = URL.createObjectURL(new Blob([await api(`resume/${r.id}`, null, { raw: true })], { type: "application/pdf" })); await chrome.tabs.create({ url: u }); setTimeout(() => URL.revokeObjectURL(u), 6e4); } catch (e) { toast(e.message); }
    } })))));
}
async function accountScope(url, key, scope) {
  if (!scope) {
    const digest = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
    scope = await digest("scope:" + await digest(key));
  }
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url + "|" + scope));
  return [...new Uint8Array(hash)].join("-");
}
async function switchAccount(scope, radarConfig) {
  const defaults = { profile: {}, resumes: [], saved: [], history: [], list: null, pending: {}, lastSync: null };
  const old = await radar(), { activeScope } = await chrome.storage.local.get("activeScope");
  const prior = activeScope || (old.key && await accountScope(old.url, old.key));
  const patch = { activeScope: scope, radar: radarConfig };
  if (prior && prior !== scope) {
    const saved = await chrome.storage.local.get(Object.keys(defaults));
    saved.resumes = (saved.resumes || []).filter(r => !r.job);
    delete saved.list;
    patch["vault:" + prior] = saved;
    Object.assign(patch, defaults, (await chrome.storage.local.get("vault:" + scope))["vault:" + scope]);
    await chrome.storage.session.remove(["login", "checkpoint"]);
  }
  await chrome.storage.local.set(patch);
  await chrome.storage.local.remove("vault:" + scope);
}
$("#mac-pair").onclick = async () => {
  try {
    const key = $("#mac-key").value.trim();
    if (!key) throw new Error("Paste the Mac key first.");
    if (!(await chrome.permissions.request({ origins: ["http://127.0.0.1/*"] }))) throw new Error("Local permission is required.");
    const r = await radar();
    if (!r.url?.startsWith("https://")) throw new Error("Connect the website first.");
    const site = await api("me"), local = await api("me", null, { conn: { url: MAC, key } });
    if (!local.writer || !site.pair || site.pair !== local.pair) throw new Error("Pairing failed. Both apps must use the same updated Job Radar account.");
    await chrome.storage.local.set({ radar: { ...r, mac: key } });
    $("#mac-key").value = ""; await connection();
  } catch (e) { $("#r-status").textContent = e.message; }
};
$("#mac-off").onclick = async () => { await chrome.storage.local.set({ radar: { ...await radar(), mac: null } }); await connection(); };
async function connection() {
  const r = await radar();
  built();
  $("#r-url").value = r.url || ""; $("#r-key").value = ""; $("#r-key").placeholder = r.key ? "Saved. Paste a new key to replace it." : "jrx_…";
  $("#r-status").textContent = r.key ? `Connected.${r.mac ? " Mac paired." : ""}${r.times?.length ? ` Job sheets sync at ${r.times.join(" and ")} while the browser is open.` : ""}` : "Not connected.";
  $("#r-off").hidden = !r.key;
}
$("#r-save").onclick = async () => {
  try {
    const url = cleanUrl($("#r-url").value.trim()), key = connectionKey(await radar(), url, $("#r-key").value.trim());
    if (!key) throw new Error("Paste the key from Job Radar first.");
    if (!(await chrome.permissions.request({ origins: [url + "/*"] }))) throw new Error("The browser needs your permission to reach that address.");
    $("#r-status").textContent = "Checking…";
    const me = await api("me", null, { conn: { url, key } });
    const old = await radar();
    await switchAccount(await accountScope(url, key, me.scope), { url, key, times: me.sheet_times, mac: old.url === url && old.key === key ? old.mac : null });
    location.reload();
    await connection();
  } catch (e) { $("#r-status").textContent = e.message; }
};
$("#r-off").onclick = async () => { await switchAccount("offline", {}); location.reload(); };
$("#r-queue").onclick = () => chrome.runtime.sendMessage("open-queue");

// ---------- job site sign-in ----------
async function signin(note = "") {
  const { login: l } = await chrome.storage.session.get("login");
  $("#l-email").value = l?.email || ""; $("#l-pass").value = ""; $("#l-pass").placeholder = l?.password ? "Saved. Type a new one to replace it." : "";
  $("#l-off").hidden = !l;
  $("#l-status").textContent = note || (l?.password ? "Saved until you close the browser." : "Not saved. Sign-in pages are left to you.");
}
$("#l-save").onclick = async () => {
  const email = $("#l-email").value.trim(), password = $("#l-pass").value || (await chrome.storage.session.get("login")).login?.password;
  if (!/^\S+@\S+\.\S+$/.test(email)) return signin("Type the email you use on job sites.");
  if (!password) { await signin("Type the password too."); $("#l-email").value = email; return; }
  await chrome.storage.session.set({ login: { email, password } });
  signin();
};
$("#l-off").onclick = async () => { await chrome.storage.session.remove("login"); signin(); };
signin();
connection();
Object.assign(data, await chrome.storage.local.get(["profile", "resumes", "saved"]));
draw();
