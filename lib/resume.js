// Reads the facts out of resume text with plain rules. Anything it can't find stays blank: it never guesses.
const SECTIONS = [
  ["education", /\beducation\b|academic background/i],
  ["projects", /\bprojects?\b/i],
  ["experience", /\bexperience\b|employment|work history/i],
  ["skills", /skills|technologies/i],
  ["other", /certificat|awards|honou?rs|activities|interests|languages|publications|volunteer|summary|objective|profile|references|coursework|leadership/i],
];
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MON = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DATE = `(?:${MON},?\\s+\\d{4}|\\d{1,2}/\\d{4}|(?:summer|fall|autumn|winter|spring)\\s+\\d{4}|\\d{4})`;
const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to)\\s*(${DATE}|present|current|now|ongoing)`, "i");
const SINGLE = new RegExp(`(?:(expected|graduat\\w*|anticipated)[:\\s]*)?(${DATE})(?:\\s*\\(?(expected)\\)?)?`, "i");
const TITLE = /\b(intern|co-?op|developer|engineer|analyst|manager|supervisor|assistant|associate|tutor|teacher|lead|specialist|consultant|scientist|researcher|designer|administrator|coordinator|strategist|technician|representative|cashier|director|president|programmer|architect|instructor|clerk|officer)\b/i;
const DEGREE = /\b(bachelor|master|b\.?\s?sc|b\.?\s?a\.?sc|b\.?\s?eng|b\.?\s?tech|m\.?\s?sc|m\.?\s?eng|mba|ph\.?\s?d|doctor|diploma|certificate|associate|b\.?\s?com|high school)/i;
const SCHOOL = /\b(university|college|polytechnic|institute|school|universit[eé]|academy)\b/i;
const NOT_A_JOB = /\b(capstone|course project|class project|personal project|academic project|hackathon)\b/i;
const PROVINCE = "ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU|Ontario|Quebec|Québec|British Columbia|Alberta|Manitoba|Saskatchewan|Nova Scotia|New Brunswick";
const STATE = "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC";
const PLACE = new RegExp(`([A-Z][\\p{L}.'-]+(?: [A-Z][\\p{L}.'-]+){0,2}),\\s*(${PROVINCE}|${STATE})\\b(?:,?\\s*(Canada|USA|United States))?`, "u");

// "May 2025" -> "2025-05"; a bare year stays "2025", because the month isn't known. A season is only a year too.
export function toYearMonth(s = "") {
  const y = s.match(/\d{4}/)?.[0];
  if (!y) return "";
  const slash = s.match(/^(\d{1,2})\//), m = slash ? +slash[1] : MONTHS.indexOf(s.trim().slice(0, 3).toLowerCase()) + 1;
  return m >= 1 && m <= 12 && !/^(summer|spring|fall|autumn|winter)/i.test(s) ? `${y}-${String(m).padStart(2, "0")}` : y;
}

const BULLET = /^[•●▪◦‣∙·*–-]\s*/;
const splitName = (s) => { const w = s.split(/\s+/); return { firstName: w[0], lastName: w.slice(1).join(" ") }; };
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s);

export function parseResume({ lines, links = [] }) {
  const blocks = { header: [] };
  let at = "header";
  for (const l of lines) {
    const bare = l.replace(/[:\s]+$/, "");
    const hit = bare.length < 48 && !BULLET.test(l) && !/[\t.,:|\d]/.test(bare) && bare.split(" ").length <= 6 && /^[A-Z]/.test(bare) && SECTIONS.find(([, re]) => re.test(bare));
    if (hit && (bare === bare.toUpperCase() || bare.split(" ").every((w) => /^([A-Z&/]|and\b|of\b)/.test(w))) && !(at === "experience" && TITLE.test(bare) && !/experience/i.test(bare))) blocks[(at = hit[0])] ??= [];
    else blocks[at].push(l);
  }
  const top = blocks.header.join("\n"), all = lines.join("\n");
  const urls = [...links, ...(top.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s|,•]*/gi) || [])].map((u) => (/^(https?|mailto):/.test(u) ? u : "https://" + u));
  const pick = (re) => urls.find((u) => re.test(u)) || "";
  const nameLine = blocks.header.flatMap((l) => l.split(/\t|\s[|•·]\s/)).find((l) => /^\p{Lu}[\p{L}.'-]+(?: \p{Lu}[\p{L}.'-]*){1,3}$/u.test(l.trim()) && !TITLE.test(l)) || "";
  const place = top.match(PLACE);
  const inCanada = place && new RegExp(`^(${PROVINCE})$`).test(place[2]);
  const basics = {
    ...(nameLine ? splitName(titleCase(nameLine.trim())) : { firstName: "", lastName: "" }),
    email: all.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] || pick(/^mailto:/).replace("mailto:", ""),
    phone: top.match(/(?:\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/)?.[0] || "",
    city: place?.[1] || "", province: place?.[2] || "", country: place ? (inCanada ? "Canada" : "United States") : "",
    linkedin: pick(/linkedin\.com\/in\//i), github: pick(/github\.com\/[\w-]+\/?$/i),
    website: urls.find((u) => /^https?:/.test(u) && !/linkedin|github|mailto|google|doi\.org/i.test(u) && top.includes(u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0])) || "",
  };
  basics.skills = skills(blocks.skills || []);
  return { basics, education: education(blocks.education || []), experience: experience(blocks.experience || []) };
}

// "Languages: Python, SQL" -> "Python, SQL". Anything that reads like a sentence is left out.
function skills(lines) {
  const joined = [];
  for (const l of lines) { const s = l.replace(BULLET, ""); if (joined.length && !/^[^,]{2,40}:/.test(s) && !BULLET.test(l) && /,\s*$/.test(joined.at(-1))) joined[joined.length - 1] += " " + s; else joined.push(s); }
  const out = joined.flatMap((l) => l.replace(/^[^,:]{2,40}:\s*/, "").split(/[,;|•\t](?![^(]*\))/)).map((x) => x.replace(/^and\s+/i, "").replace(/[.\s]+$/, "").trim()).filter((x) => x && x.length <= 40 && x.split(" ").length <= 5);
  return [...new Set(out)].slice(0, 40).join(", ");
}

function education(lines) {
  const out = [];
  for (const l of lines) {
    if (BULLET.test(l) || /^(relevant )?coursework/i.test(l)) continue;
    const range = l.match(RANGE), one = range ? null : l.match(SINGLE);
    const text = l.replace(RANGE, "").replace(one?.[0] ?? "\0", "").replace(/[\s|,–—-]+$/, "").trim();
    const gpa = l.match(/\bC?GPA[:\s]*([\d.]+)/i)?.[1];
    let cur = out.at(-1);
    const cells = text.split(/\t|\s\|\s/).map((c) => c.trim()).filter(Boolean);
    const school = cells.find((c) => SCHOOL.test(c) && !DEGREE.test(c)), degree = cells.find((c) => DEGREE.test(c));
    if ((school && (!cur || cur.school)) || (degree && (!cur || cur.degree))) out.push((cur = { school: "", degree: "", field: "", start: "", end: "", gpa: "" }));
    if (!cur) continue;
    if (school) cur.school = school.replace(PLACE, "").replace(/[\s,–—-]+$/, "");
    if (degree) Object.assign(cur, splitDegree(degree));
    if (range) { cur.start = toYearMonth(range[1]); cur.end = toYearMonth(range[2]); } else if (one) cur.end = toYearMonth(one[2]);
    if (gpa) cur.gpa = gpa;
  }
  return out;
}

function splitDegree(s) {
  s = s.replace(/\s*[(,]?\s*C?GPA.*$/i, "").split(/\s+(?:—|–|-{2,3}|-)\s+/)[0].trim();
  const named = s.match(/^(.*?(?:degree|diploma|b\.?a?\.?sc\.?|b\.?eng\.?|m\.?sc\.?|bachelor of (?:science|arts|engineering|technology|commerce|applied science)|master of (?:science|engineering|arts)))\s*(?:,|in|:|\()\s*(.+?)\)?$/i);
  if (named) return { degree: named[1].trim(), field: named[2].trim() };
  const of = s.match(/^((?:bachelor|master)(?:'s)?) of (.+)$/i);
  return of ? { degree: s, field: of[2].replace(/\s*\(.*\)$/, "") } : { degree: s, field: "" };
}

function experience(lines) {
  const out = [];
  // An entry's heading is the date line plus the plain line directly above or below it; bullets follow.
  const entries = [];
  let head = [], cur = null;
  for (const l of lines) {
    const bullet = BULLET.test(l), dated = RANGE.test(l) && l.length < 160;
    if (bullet) { if (!cur && head.length) entries.push((cur = { head, body: [] })); head = []; cur?.body.push(l.replace(BULLET, "")); continue; }
    const headingLike = dated || l.includes("\t") || (l.length < 90 && /^[A-Z]/.test(l) && !/[.;,]$/.test(l) && (TITLE.test(l) || /\s[|–—]\s/.test(l)));
    if (cur?.body.length && !headingLike) { cur.body[cur.body.length - 1] += (/[\p{L}]-$/u.test(cur.body.at(-1)) ? "" : " ") + l; continue; }
    if (cur?.body.length || (cur && dated && RANGE.test(cur.head.join("\n")))) cur = null;
    if (!cur) entries.push((cur = { head: [], body: [] }));
    cur.head.push(l);
  }
  for (const { head, body } of entries) {
    const text = head.join("\n"), range = text.match(RANGE);
    if (!range) continue;
    const place = text.match(PLACE)?.[0] || "";
    const cells = text.replace(RANGE, "").replace(place || "\0", "").split(/\t|\n|\s[|]\s|\s+[—–]\s+|\s-{1,3}\s/).map((c) => c.replace(/^[\s,(]+|[\s,(|–—]+$/g, "")).filter(Boolean);
    let title = cells.find((c) => TITLE.test(c)) || "", company = cells.find((c) => c !== title) || "";
    if (cells.length === 1 && /,\s/.test(cells[0])) { const [a, ...b] = cells[0].split(/,\s+/); [title, company] = TITLE.test(a) ? [a, b.join(", ")] : [b.join(", "), a]; }
    const end = /present|current|now|ongoing/i.test(range[2]) ? "" : toYearMonth(range[2]);
    out.push({ title, company, location: place, start: toYearMonth(range[1]), end, current: !end, isJob: !NOT_A_JOB.test(text), description: body.map((b) => "• " + b).join("\n") });
  }
  return out;
}
