// Stands in for the browser and Job Radar while timing, with made-up people and jobs. Delays are the ones measured on the real thing.
const RADAR_MS = 800, B = parent.bench;
const day = 864e5, iso = (d) => new Date(Date.now() - d).toISOString(), ev = () => { const l = []; return { addListener: (f) => l.push(f), fire: (...a) => l.map((f) => f(...a)) }; };
const answers = { work: { canada: { authorized: "yes", sponsor: "no" }, usa: { authorized: "no", sponsor: "yes" } }, prevEmployed: "no", over18: "yes", relocate: "yes", gender: "Prefer not to say", race: "Prefer not to say", veteran: "Prefer not to say", disability: "Prefer not to say" };
export const profile = { basics: { firstName: "Asha", lastName: "Rao", email: "asha@example.com", phone: "416-555-0142", street: "1 Example Street", address: "1 Example Street", city: "Toronto", province: "Ontario", postal: "M5V 2T6", country: "Canada", linkedin: "https://linkedin.com/in/x", github: "https://github.com/x", website: "https://asha.example" }, education: [{ school: "Example College", degree: "Bachelor's Degree", field: "Computer Science", end: "2027-12" }], experience: [], answers };
if (B.agree) profile.agree = true;
const file = btoa("%PDF-1 ".repeat(9000)); // about 63 KB, an ordinary one-page resume
export const store = { profile, saved: [], radar: { url: "https://radar.example", key: "k", times: [] }, resumes: Array.from({ length: 25 }, (_, i) => ({ name: `Asha_${i}.pdf`, type: "application/pdf", data: file, job: 5000 + i, doc: 100 + i, label: `Maple ${i}, Junior Analyst` })) };
const list = Array.from({ length: 75 }, (_, i) => ({ id: 100 + i, name: `Asha_${i}.pdf`, company: `Maple ${i}`, title: "Junior Analyst", at: iso(i * day) }));
const jobs = B.jobs || Array.from({ length: 893 }, (_, i) => ({ id: i + 1, title: i ? `Data Analyst Intern ${i}` : "Data Analyst Intern", company: i ? `Cedar ${i % 200}` : "Birch Labs", built: i < 3, resume_id: null, locations: ["Toronto, ON"], url: `${parent.location.origin}/tests/bench/apply.html?job=1${B.hard ? "&hard=1" : ""}`, board: i > 5 && i % 4 === 0, relevance: 90 - (i % 50), eligibility: "ok", posted_at: iso(36e5 + i * 36e5) }));
if (B.kept) store.list = B.kept;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function radar(path, body) {
  await wait(RADAR_MS);
  if (path === "outcome") B.told?.push(body);
  return path.startsWith("queue") ? { jobs } : path.startsWith("resumes") ? { resumes: list } : path.startsWith("report") ? { jobs: B.report || [] } : path.startsWith("resolve") ? { url: (jobs.find((j) => j.id === body?.job_id) || jobs[0]).url, board: false, site: "bench", jd: "" }
    : path === "resume" ? { pdf_doc_id: 7, name: "Asha_Birch.pdf", reused: true } : { ok: true };
}
// What background.js answers a form. Everything crosses to the page as a copy, as in the browser.
export const background = async (m) => structuredClone(m?.type === "details" ? { profile, saved: [], layout: undefined, resumes: B.slim ? store.resumes.map(({ data, ...r }) => r) : store.resumes } : m?.type === "resumes" ? { value: (await radar("resumes")).resumes } : m?.type === "resume" ? { value: file } : { value: {} });
const onMessage = ev(), onUpdated = ev(), onCreated = ev(), onRemoved = ev(), quiet = () => new Proxy(function () {}, { get: (t, k) => (k === "then" ? undefined : quiet()), apply: () => Promise.resolve([]) });
const tabs = new Map(); let ids = 1;
const info = (id) => { const f = tabs.get(id), w = f?.contentWindow; if (!f) throw new Error("No tab"); return { id, url: w.location.href, status: w.document.readyState === "complete" ? "complete" : "loading", windowId: 1 }; };
const go = (id, url) => { const f = tabs.get(id); f.onload = () => { ready(f.contentWindow, id); onUpdated.fire(id, { status: "complete" }, info(id)); }; f.src = url; };
const ready = (w, id) => { w.chrome = { runtime: { sendMessage: async (m) => { const heard = onMessage.fire(m, { tab: { id } }, () => {}); return background(m, heard); } } }; };
window.chrome = new Proxy({
  storage: { local: { get: async (k) => structuredClone(k == null ? store : Object.fromEntries([].concat(k).map((x) => [x, store[x]]))), set: async (o) => { Object.assign(store, structuredClone(o)); if (o.list) B.kept = o.list; }, remove: async () => {} }, onChanged: ev() },
  runtime: { id: "x", getURL: (x) => x, getManifest: () => ({ version: "0" }), onMessage, sendMessage: background }, permissions: { request: async () => true, contains: async () => true },
  windows: { onFocusChanged: ev(), create: async ({ url }) => ({ id: 1, tabs: [await chrome.tabs.create({ url })] }), update: async () => {} },
  tabs: { onUpdated, onCreated, onRemoved, onActivated: ev(), get: async (id) => info(id), create: async ({ url }) => { const id = ids++; tabs.set(id, B.frame()); go(id, url); return { id, url, windowId: 1 }; }, update: async (id, { url }) => { if (url) go(id, url); }, query: async () => [], getCurrent: async () => ({ id: 0 }) },
  scripting: { executeScript: async ({ target, func, files, args = [] }) => {
    const w = tabs.get(target.tabId).contentWindow; if (!w.chrome) ready(w, target.tabId);
    B.calls = (B.calls || 0) + 1;
    if (files) { for (const f of files) w.eval(await B.source(f)); return [{ frameId: 0 }]; }
    return [{ frameId: 0, result: structuredClone(await w.eval(`(${func})`)(...structuredClone(args))) }];
  } } }, { get: (t, k) => t[k] ?? quiet() });
const real = fetch;
window.fetch = async (u, o) => (String(u).includes("/api/ext/") ? new Response(/resume\/\d+$/.test(u) ? (await wait(RADAR_MS), Uint8Array.from(atob(file), (c) => c.charCodeAt(0))) : JSON.stringify(await radar(String(u).split("/api/ext/")[1], o?.body && JSON.parse(o.body))), { headers: { "content-type": "application/json" } }) : real(u, o));
