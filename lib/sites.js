// Job boards. Four of them (LinkedIn, Indeed, Jobright, csjobs.ca) ban automated use in their terms, and the others are
// treated the same way in an apply run: only you open and click them. Keep in step with BOARDS in Job Radar's app/direct.py.
export const BOARDS = ["linkedin.com", "indeed.com", "jobright.ai", "csjobs.ca", "glassdoor.com", "glassdoor.ca", "ziprecruiter.com", "simplify.jobs",
  "zapply.jobs", "builtin.com", "builtintoronto.com", "careerbeacon.com", "workopolis.com", "jobillico.com", "jobleads.com",
  "jobs.ca", "iagora.com", "interninsider.me", "monster.ca", "monster.com", "wellfound.com", "joinhandshake.com", "talent.com",
  "eluta.ca", "jooble.org", "adzuna.ca", "adzuna.com", "jobs.anitab.org", "ripplematch.com", "dice.com", "google.com"];
const BANNED = ["linkedin.com", "indeed.com", "jobright.ai", "csjobs.ca"];
const host = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };
const inList = (list) => (url) => { const h = host(url); return list.some((b) => h === b || h.endsWith("." + b)); };
export const isBoard = inList(BOARDS), isBanned = inList(BANNED), siteOf = (url) => host(url).replace(/^www\./, "");
export const isWeb = (url) => /^https?:\/\//.test(url || "");

// Which country a job is in, from its listed places; "" when it isn't clear, so work-permit questions are left to you.
const PROV = /\b(canada|ontario|quebec|qu[eé]bec|british columbia|alberta|manitoba|saskatchewan|nova scotia|new brunswick|newfoundland|prince edward island)\b|,\s*(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU)\b/i;
const STATE = /\b([Uu]nited [Ss]tates|U\.S\.A?|USA?)\b|,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;
export function countryOf(places) {
  const got = new Set((places || []).map((p) => { const ca = PROV.test(p), us = STATE.test(p); return ca === us ? "" : ca ? "canada" : "usa"; }));
  return got.size === 1 ? [...got][0] : "";
}

// The only sites your saved job-site password is ever typed into: large application systems, by their own addresses.
// A posting can link anywhere, so an unknown site never gets it.
const SIGNIN = ["myworkdayjobs.com", "myworkdaysite.com", "icims.com", "taleo.net", "successfactors.com", "successfactors.eu", "brassring.com"];
export const canSignIn = (url) => /^https:/.test(url || "") && inList(SIGNIN)(url);

// The employer's own number for a posting, as job addresses carry it: ".../Business-Analyst_R100031168-1/apply".
const numberIn = (url) => String(url || "").match(/(?:\/|[?&](?:gh_jid|job_?id|reqid)=)(\d{5,}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?=\/|[?&#]|$)/i)?.[1].toLowerCase() || String(url || "").match(/(?:^|[_/=])((?:JR|REQ|R)[-_]?\d{5,})(?!\d)/i)?.[1].toUpperCase().replace(/[-_]/g, "") || "";
// Is this page about another job at the same place? Only when both addresses carry a number.
export const otherJob = (jobUrl, pageUrl) => { const a = numberIn(jobUrl), b = numberIn(pageUrl); return !!(a && b && a !== b); };
