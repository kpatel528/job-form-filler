// A click on the toolbar icon fills the current page. The only thing that runs by itself is the job sheet sync.
import { api, letterFor, radar, toBase64 } from "./lib/radar.js";
import { newAccount } from "./lib/account.js";
import { canSignIn, countryOf, isBanned } from "./lib/sites.js";
import { fromForm, fromUs, keepLayout, mergeAnswers } from "./lib/guard.js";
const FILES = ["lib/match.js", "fill.js"];

// The Job Radar key and the job-site password live in this storage. Only the extension's own pages may read it: the code that
// works inside a job site asks for what it needs (see "details" below), so a site that broke into that code finds neither.
const lock = () => chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
lock();
async function migrateLogin() {
  const { login } = await chrome.storage.local.get("login");
  if (login) {
    await chrome.storage.session.set({ login });
    await chrome.storage.local.remove("login");
  }
}
migrateLogin().catch(() => console.warn("Check sign-in storage in My details"));

async function notice(tabId, text) {
  await chrome.action.setBadgeText({ tabId, text: "–" });
  await chrome.action.setTitle({ tabId, title: text });
}

// ---------- sheet sync at the times set in Job Radar (12:03 and 18:00), while the browser is open ----------
async function plan() {
  const { times = [], key } = await radar();
  for (const a of await chrome.alarms.getAll()) if (a.name.startsWith("sheets ")) await chrome.alarms.clear(a.name);
  if (key) for (const t of times) {
    const [h, m] = t.split(":").map(Number), at = new Date();
    at.setHours(h, m, 5, 0);
    if (at <= new Date()) at.setDate(at.getDate() + 1);
    await chrome.alarms.create("sheets " + t, { when: +at });
  }
}
async function sync() {
  try {
    const r = await api("sync-sheets", {});
    if (r.ran) await chrome.storage.local.set({ lastSync: { at: Date.now(), new: r.new, status: r.status } });
  } catch (e) {
    // Job Radar's own hourly timer picks up a sync that fails here.
    await chrome.storage.local.set({ lastSync: { at: Date.now(), error: e.message } });
  }
}
chrome.alarms.onAlarm.addListener(async (a) => { if (a.name.startsWith("sheets ")) { await plan(); await sync(); } });
chrome.runtime.onStartup.addListener(async () => { await plan(); if ((await radar()).key) await sync(); }); // catches a time missed while the browser was closed
chrome.storage.onChanged.addListener((c) => { if (c.radar) plan(); });

// ---------- pages ----------
async function openQueue() {
  const url = chrome.runtime.getURL("queue.html"), [tab] = await chrome.tabs.query({ url });
  if (!tab) return chrome.tabs.create({ url });
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await lock();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: "queue", title: "Open the apply queue", contexts: ["action"] });
  chrome.contextMenus.create({ id: "guide", title: "How to use this", contexts: ["action"] });
  await plan();
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") });
});
chrome.contextMenus.onClicked.addListener((i) => { if (i.menuItemId === "queue") openQueue(); if (i.menuItemId === "guide") chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") }); });
chrome.runtime.onMessage.addListener((m, from) => { if (!fromUs(from, chrome.runtime.id)) return; if (m === "open-profile") chrome.runtime.openOptionsPage(); if (m === "open-queue") openQueue(); });

// What the code on a form may ask for: your details, the list of built resumes, the one you pick, and to remember answers.
// Also, for a resume Job Radar built, the cover letter and transcript its posting asks for. Never the key or the password.
let writing = Promise.resolve();
const remember = (answers) => (writing = writing.catch(() => {}).then(async () => { // one at a time, so two tabs can't overwrite each other
  const { saved = [] } = await chrome.storage.local.get("saved");
  await chrome.storage.local.set({ saved: mergeAnswers(saved, answers) });
}));
const layout = async (value) => {
  const { layout: old = {} } = await chrome.storage.local.get("layout"), now = keepLayout(old, value);
  if (value) await chrome.storage.local.set({ layout: now });
  return now;
};
// A form gets your resumes' names. The files are large, so each one crosses only when you pick it.
const noFiles = async () => { const d = await chrome.storage.local.get(["profile", "resumes", "saved", "layout"]); return { ...d, resumes: (d.resumes || []).map(({ data, ...r }) => r) }; };
const oneFile = async ({ id, name }) => {
  const { resumes = [] } = await chrome.storage.local.get("resumes"), kept = resumes.find((r) => (Number.isInteger(id) ? r.doc === id : !r.doc && r.name === name));
  if (kept?.data) return kept.data;
  if (!Number.isInteger(id)) throw new Error("That file isn't in this browser any more.");
  return toBase64(await api(`resume/${id}`, null, { raw: true }));
};
// The papers a posting asks for next to the resume. Job Radar hands over the transcript only if you switched that on there.
const papers = ({ id }, more = "", body = null, opt) => { if (!Number.isInteger(id)) throw new Error("That resume isn't from Job Radar."); return api(`papers/${id}${more}`, body, opt); };
const onePaper = async (m) => toBase64(await papers(m, `/file?parts=${String(m.parts).replace(/[^a-z,]/g, "")}`, null, { raw: true }));
// Each built resume with where its job is, from the job list this browser last loaded, for questions such as "the country this job is in".
const builtFor = async (resumes) => {
  const { list } = await chrome.storage.local.get("list"), at = new Map((list?.jobs || []).map((j) => [j.id, j]));
  return resumes.map((r) => { const j = at.get(r.job_id); return j ? { ...r, about: { country: countryOf(j.locations), places: j.locations, source: j.source } } : r; });
};
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (!fromForm(from, chrome.runtime.id) || isBanned(from.url)) return;
  const work = m?.type === "details" ? noFiles : m?.type === "layout" ? () => layout(m.value) : m?.type === "remember" ? () => remember(m.answers) : m?.type === "resumes" ? async () => ((await radar()).key ? builtFor((await api("resumes")).resumes) : []) : m?.type === "resume" ? () => oneFile(m)
    : m?.type === "papers" ? async () => papers(m) : m?.type === "letter" ? async () => { if (!Number.isInteger(m.id)) throw new Error("That resume isn't from Job Radar."); return letterFor(m.id, { most: 35, sleep: (ms) => new Promise((r) => setTimeout(r, ms)) }); } : m?.type === "paper" ? () => onePaper(m) : null;
  if (!work) return;
  work().then((value) => reply(m.type === "details" ? value : { value }), (e) => reply(m.type === "details" ? null : { error: e.message }));
  return true;
});

// ---------- filling one page ----------
// On a sign-in or sign-up page the icon puts your saved email and password in. You press the button.
async function signInPage(tabId) {
  const { login } = await chrome.storage.session.get("login"), { profile } = await chrome.storage.local.get("profile");
  const frame = await chrome.webNavigation.getFrame({ tabId, frameId: 0 });
  if (!frame?.documentId || !canSignIn(frame.url)) return false;
  const target = { tabId, documentIds: [frame.documentId] };
  await chrome.scripting.executeScript({ target, files: ["lib/signin.js"] });
  const [{ result: mode }] = await chrome.scripting.executeScript({ target, func: () => globalThis.__jrSignIn.mode() });
  if (!mode) return false;
  const ok = login?.email && login?.password && (await chrome.scripting.executeScript({ target, func: (c) => globalThis.__jrSignIn.fill(c), args: [login] }))[0].result;
  const ticked = ok && mode === "up" && profile?.agree && (await chrome.scripting.executeScript({ target, func: () => globalThis.__jrSignIn.agree() }))[0].result;
  await chrome.scripting.executeScript({ target, func: (t, m) => globalThis.__jobFormFiller.showNote(t, m), args: !login?.password ? ["This page wants a sign-in", "Add your job-site email and password on My details, and this button will fill them in."] : !ok ? ["I couldn't fill this sign-in", "Please type it yourself."]
    : mode === "in" ? ["Email and password filled", "Press Sign In. If you don't have an account here yet, open Create Account and press this extension's icon again."] : ["Sign-up form filled", `${ticked ? "I ticked the terms. Read them, untick the box if you don't agree," : "Read the terms, tick the box if you agree,"} then press Create Account. If you already have an account, open Sign In and press this extension's icon again.`] });
  return true;
}
async function fillTab(tab) {
  if (!tab.url?.startsWith("https://")) return notice(tab.id, "Open a secure HTTPS application page first.");
  const { profile } = await chrome.storage.local.get("profile");
  if (!profile?.basics?.firstName) return chrome.runtime.openOptionsPage();
  if (isBanned(tab.url || "")) return notice(tab.id, "Turned off on this site, whose rules forbid automation");
  try {
    const frame = await chrome.webNavigation.getFrame({ tabId: tab.id, frameId: 0 });
    if (!frame?.documentId || frame.url !== tab.url) return notice(tab.id, "Page changed. Try again.");
    const target = { tabId: tab.id, documentIds: [frame.documentId] };
    await chrome.scripting.executeScript({ target, files: FILES });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["lib/page.js"] }); // also reads the job's description for the panel
    if (profile.cookies !== false) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => globalThis.__jrPage?.noCookies() });
    }
    const account = (await chrome.scripting.executeScript({ target, func: () => !!globalThis.__jrPage?.look()?.account }))[0]?.result;
    if (account) await newAccount(target, tab.url).catch(() => false);
    else if (canSignIn(tab.url) && (await signInPage(tab.id))) return;
    const run = await Promise.race([chrome.scripting.executeScript({ target, func: async () => { try { return await globalThis.__jobFormFiller.run(); } catch (e) { globalThis.__jobFormFiller.showError(e.message); return { fields: 1 }; } } }), new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out. Review the page before retrying.")), 180000))]);
    if (!run.some((r) => r.result?.fields || r.result?.review)) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => globalThis.__jobFormFiller.showEmpty() });
    }
  } catch (e) {
    console.warn("Could not run on this page:", e.message);
    await notice(tab.id, /permission|access/i.test(e.message) ? "Grant access to this employer page first." : /Timed out/.test(e.message) ? e.message : "Reload this application page and try again.");
  }
}
chrome.action.onClicked.addListener(fillTab);
