// The apply run: several applications side by side, and one line of the ones that need you (lib/line.js). It lives in this page, not in the background worker, because the browser stops workers during long waits.
// It can press Apply and Next (lib/page.js). It can sign in on a few known application systems
// (lib/signin.js). It has no code that presses Submit or Create Account, or that gets past a CAPTCHA.
import { LOCAL, api, radar, letterFor, toBase64, viaMac, writeApi } from "./lib/radar.js";
import { newAccount } from "./lib/account.js";
import { canSignIn, countryOf, isBanned, isBoard, isWeb, otherJob, siteOf } from "./lib/sites.js";
import { GROUPS, age, group, hoursIn, inOrder, within as postedWithin } from "./lib/when.js";
import { fromForm } from "./lib/guard.js";
import { inLineOrder, limit, nextJob, nextUp, room } from "./lib/line.js";

const $ = (s) => document.querySelector(s);
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const jobs = new Map(), run = { on: false, stop: false, why: "", id: "", cost: 0, all: [] };
let windowId = null, report = [];

// A hidden tab's own timers are slowed to one a minute; a worker's are not.
const clock = new Worker("lib/clock.js");
const waits = new Map(); let waitId = 0;
clock.onmessage = (e) => { waits.get(e.data)?.(); waits.delete(e.data); };
const sleep = (ms) => new Promise((r) => { waits.set(++waitId, r); clock.postMessage([waitId, ms]); });

// ---------- sound and notification ----------
let audio;
const TUNES = { needs: [[660, 0], [440, 0.2], [660, 0.4], [440, 0.6]], ready: [[523, 0], [659, 0.15], [784, 0.3]], end: [[784, 0], [523, 0.25]] };
async function ring(kind) {
  audio ??= new AudioContext();
  await audio.resume();
  for (const [hz, at] of TUNES[kind]) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.2);
  }
}
function tell(kind, title, message, id = "queue") {
  ring(kind).catch(() => {});
  chrome.notifications.create(String(id), { type: "basic", iconUrl: "icons/128.png", title, message: message.slice(0, 200), requireInteraction: kind === "needs", silent: true });
}
chrome.notifications.onClicked.addListener((id) => { chrome.notifications.clear(id); const j = id === "turn" && jobs.get(turn.id); if (j) take(j); else show(); });
async function show(j) {
  try { const t = await chrome.tabs.get(j?.tab ?? (await chrome.tabs.getCurrent()).id); await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); } catch { /* closed since */ }
}

// ---------- your turn ----------
// Many forms may need you, but you're asked about one at a time. The rest wait in line without a sound. Once it's dealt with, you're
// taken to the next one.
const turn = { id: null, taken: false, laid: null, putOff: 0, bar: null, key: "" };
const yours = (j) => !!j.tab && !j.quiet && (j.looking || (!j.busy && ["needs", "ready"].includes(j.state)));
const line = () => inLineOrder([...jobs.values()].filter(yours));
let turning = false, turnAgain = false;
async function takeTurns() {
  if (turning) { turnAgain = true; return; }
  turning = true;
  try {
    do {
      turnAgain = false;
      const held = jobs.get(turn.id);
      if (!held || !yours(held)) {
        const j = nextUp(line(), turn.laid);
        turn.id = j?.id ?? null; turn.taken = false;
        chrome.notifications.clear("turn");
        if (j) {
          turn.laid = null;
          if (await here()) await take(j);
          else tell(j.state === "ready" ? "ready" : "needs", j.state === "ready" ? `${j.company} is ready to submit` : `${j.company} needs you`, `${j.note} Click to go there.`, "turn");
          draw();
        }
      }
      await putBar();
    } while (turnAgain);
  } finally { turning = false; }
}
// Are you with the apply run right now? Then you're taken to the next form. Otherwise you get one pop-up, and nothing moves until you click it.
const mine = new Set(); // every tab this run has used
let watching = null;
async function here() {
  try {
    const w = await chrome.windows.getLastFocused({ populate: true }), t = w.focused && w.tabs.find((x) => x.active);
    if (!t) return false;
    if (t.id === (await chrome.tabs.getCurrent()).id) return !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.activeElement.type === "checkbox";
    const on = [...jobs.values()].find((x) => x.tab === t.id);
    return mine.has(t.id) && !(on?.state === "working" && on.id === watching); // you pressed Show to watch this one being filled: you're not pulled away from it
  } catch { return false; }
}
async function take(j) {
  turn.id = j.id; turn.taken = true; j.quiet = false;
  chrome.notifications.clear("turn");
  await show(j);
  // Some pages only draw their menus while they're in front. If it got stuck out of sight, it gets one more try now that you can see it.
  if (j.retry && j.state === "needs" && !j.busy) { j.retry = false; j.looking = true; resume(j); }
}
function later(j) { j.later = ++turn.putOff; turn.laid = j.id; if (turn.id === j.id) turn.id = null; draw(); }
// The note on the form itself: what it needs, and how many wait after it.
async function putBar(force = false) {
  const j = jobs.get(turn.id), rest = line().length - 1, busy = [...jobs.values()].filter((x) => x !== j && x.state === "working").length, good = j?.state === "ready";
  const o = j && j.tab && turn.taken ? { good, title: j.looking ? `Trying ${j.company} again` : good ? `${j.company} is ready to submit` : `${j.company} needs you`,
    note: j.looking ? "It got stuck while this page was out of sight. One moment." : good ? `Read it through, then press the site's own Submit button. ${j.note}` : j.note,
    acts: j.looking ? [] : [...(good ? [["I submitted it", "sent"]] : j.onForm ? [] : [["Continue", "continue"]]), ...(rest > 0 ? [["Do this later", "later"]] : []), ["Skip this job", "skip"]],
    more: [rest > 0 ? `${rest} more ${rest === 1 ? "is" : "are"} waiting after this one.` : "Nothing else is waiting for you.", busy ? `${busy} still being filled.` : ""].filter(Boolean).join(" ") } : null;
  const key = JSON.stringify([o && j.tab, o]);
  if (key === turn.key && !force) return;
  turn.key = key;
  const put = async (tab, x) => { try { const t = await chrome.tabs.get(tab); if (!isWeb(t.url) || isBoard(t.url)) return; if (x) await inject(tab, {}, ["lib/bar.js"]); await script({ target: { tabId: tab }, func: (v) => { globalThis.__jrBar?.(v); }, args: [x] }, 4000); } catch { /* the page is moving, or is gone: it's tried again in a moment */ } };
  if (turn.bar && turn.bar !== (o && j.tab)) await put(turn.bar, null);
  turn.bar = o ? j.tab : null;
  if (o) await put(j.tab, o);
}
// You went to a waiting form yourself: that one is yours now.
chrome.tabs.onActivated.addListener(({ tabId }) => { const j = [...jobs.values()].find((x) => x.tab === tabId); if (j && j.id !== turn.id && yours(j)) { take(j); draw(); } });
chrome.windows.onFocusChanged.addListener((id) => { const j = jobs.get(turn.id); if (id === windowId && j && !turn.taken && yours(j)) take(j).then(draw); });

// ---------- sharing ----------
const files = limit(1); // the kept resumes are one list: two jobs must not rewrite it at once
const build = limit(2); // new resumes and letters cost money, so only a few are ever under way when your daily limit is reached
const inTurn = limit(1); // tabs are opened one after another
// Two forms on one employer's site share a sign-in, so they take turns, with a pause between them.
const cool = new Map();
const hostOf = (j) => (isBoard(j.url) ? "" : siteOf(j.url));
const inside = (j) => { const h = hostOf(j); return !!h && [...jobs.values()].some((x) => x !== j && x.inside && hostOf(x) === h); };
// If one of them is waiting for you to sign in, the others wait too: you're asked once, not five times.
const held = (j) => { const h = hostOf(j); return !!h && [...jobs.values()].some((x) => x !== j && x.tab && x.state === "needs" && x.blocker && hostOf(x) === h); };
const siteTaken = (j) => cool.get(hostOf(j)) > Date.now() || inside(j) || held(j);
function leave(j) { j.inside = false; const h = hostOf(j); if (h && j.state !== "waiting") cool.set(h, Date.now() + 2000 + Math.random() * 3000); }

// ---------- tabs ----------
async function open(j, url, front = false) {
  j.opened = j.landing = true; j.strayed = false;
  await inTurn(() => openTab(j, url, front));
  mine.add(j.tab);
  j.checkUrl = url; checkpoint();
  for (const x of jobs.values()) if (x !== j && x.child === j.tab) x.child = null;
}
async function openTab(j, url, front) {
  if (j.tab) { await chrome.tabs.update(j.tab, front ? { url, active: true } : { url }); return; }
  let t;
  try { if (windowId) t = await chrome.tabs.create({ windowId, url, active: front }); } catch { windowId = null; }
  if (!t) { const w = await chrome.windows.create({ url, focused: false, width: 1200, height: 900 }); windowId = w.id; t = w.tabs.find((x) => (x.pendingUrl || x.url || "").startsWith(new URL(url).origin)) || w.tabs.at(-1); } // Opera puts its own page first
  j.tab = t.id;
  if (!tops.has(t.windowId)) { const [top] = await chrome.tabs.query({ active: true, windowId: t.windowId }); if (top) inFront(t.windowId, top.id); }
}
// Never read, fill or finish a page that is about another job.
function mustBeOurs(j, tab) {
  const url = tab.pendingUrl || tab.url;
  if (!otherJob(j.url, url)) {
    if (/^https:/.test(url) && !isBoard(url) && new URL(url).origin !== (j.allowedOrigin || new URL(j.url).origin)) {
      j.redirect = url;
      throw stopped("Check this new employer address before continuing: " + siteOf(url));
    }
    j.checkUrl = url; j.redirect = null;
    return;
  } j.strayed = true; letGo(j); throw stopped(gone(j)); }
// Done with this job's tab: stop following it, but leave it open. Only you close tabs.
function letGo(j) { j.tab = j.child = null; }
// An Apply button may open a new tab: follow it. A new tab's "opener" can't be trusted for this: the browser may name whichever tab is in
// front, which with several jobs open is another job. That would put one job's resume on another job's form. This event names the page
// the link was really on, and stays silent about tabs this page opens itself.
const tops = new Map(); // window: the tab in front, and the one before it
const inFront = (windowId, tabId) => { const was = tops.get(windowId)?.now; if (was !== tabId) tops.set(windowId, { now: tabId, before: was }); };
chrome.tabs.onActivated.addListener(({ windowId, tabId }) => inFront(windowId, tabId));
chrome.webNavigation.onCreatedNavigationTarget.addListener(async ({ sourceTabId, tabId }) => {
  for (const j of jobs.values()) if (j.tab === sourceTabId) {
    j.child = tabId; mine.add(tabId);
    await sleep(150);
    const t = await chrome.tabs.get(tabId).catch(() => null), was = t && tops.get(t.windowId);
    if (was?.now === tabId && was.before && was.before !== sourceTabId) await chrome.tabs.update(was.before, { active: true }).catch(() => {}); // a page out of sight brought its new tab to the front: put back what you had there
  }
});
chrome.tabs.onRemoved.addListener((id) => {
  for (const j of jobs.values()) {
    if (j.child === id) j.child = null;
    if (j.tab !== id) continue;
    j.tab = j.child || null; j.child = null;
    if (!j.tab && j.state === "ready") { j.closedTab = true; draw(); }
    else if (!j.tab && ["needs", "board"].includes(j.state)) { j.note = gone(j); draw(); }
  }
  takeTurns();
});

// A page that hangs must not hang the run.
const within = (ms, p) => Promise.race([p, sleep(ms).then(() => { throw stopped("This page stopped responding"); })]);
const script = (what, ms = 20000) => within(ms, chrome.scripting.executeScript(what));
const inject = (tabId, target, files) => script({ target: { tabId, ...target }, files });
// Asks lib/page.js in every frame. It is only sent to the page when a frame doesn't have it yet.
async function ask(j, func) {
  const frames = await chrome.webNavigation.getAllFrames({ tabId: j.tab });
  const top = frames.find((f) => f.frameId === 0);
  if (!top?.url.startsWith("https://") || isBoard(top.url)) return [];
  mustBeOurs(j, top);
  const documents = frames.filter((f) => f.documentId && f.url.startsWith("https://") && new URL(f.url).origin === new URL(top.url).origin && !otherJob(j.url, f.url));
  if (!documents.length) return [];
  const target = { tabId: j.tab, documentIds: documents.map((f) => f.documentId) };
  const what = { target, func }, seen = await script(what);
  if (!seen.some((r) => r.result === "new")) return seen;
  await script({ target, files: ["lib/page.js"] });
  return script(what);
}
// The page itself, when it is one that may not be read.
function shut(tab) {
  if (!tab.url?.startsWith("https://")) return { empty: true, url: tab.url || "", sig: tab.url || "" };
  return isBoard(tab.url) ? { board: true, url: tab.url, sig: tab.url } : null;
}
// Only whether it has changed: cheap enough to ask many times a second.
async function glance(j) {
  if (j.over) throw OVER();
  const tab = await chrome.tabs.get(j.tab), no = shut(tab);
  if (no) return no;
  mustBeOurs(j, tab);
  const all = (await ask(j, () => { if (globalThis.__jrPage === undefined) return "new"; try { return globalThis.__jrPage?.glance(); } catch { return null; } })).map((r) => r.result).filter((r) => r?.sig);
  if (!all.length) return { empty: true, url: tab.url, sig: tab.url };
  return { sig: all.map((r) => r.sig).join("¦"), net: all.reduce((n, r) => n + r.net, 0), busy: all.some((r) => r.busy), loading: tab.status !== "complete" };
}
async function look(j) {
  if (j.over) throw OVER();
  const tab = await chrome.tabs.get(j.tab), no = shut(tab);
  mustBeOurs(j, tab);
  if (no) return no;
  const seen = await ask(j, () => { if (globalThis.__jrPage === undefined) return "new"; try { return globalThis.__jrPage?.look(); } catch (e) { return { failed: e.message }; } });
  const bad = seen.find((r) => r.frameId === 0 && r.result?.failed), all = seen.filter((r) => r.result && !r.result.failed);
  if (bad) return { empty: true, why: `I couldn't read this page (${bad.result.failed})`, url: tab.url, sig: tab.url };
  const top = all.find((r) => r.frameId === 0)?.result;
  if (!top) return { empty: true, url: tab.url, sig: tab.url };
  const form = all.filter((r) => r.result.form).sort((a, b) => b.result.fields - a.result.fields)[0];
  const act = form || all.find((r) => r.frameId === 0 && (r.result.apply || r.result.next)) || all.find((r) => r.result.apply);
  const p = act?.result || top;
  return { ...top, topDocument: all.find(r => r.frameId === 0)?.documentId, form: !!form, documentId: (act || all.find((r) => r.frameId === 0))?.documentId, frame: act?.frameId ?? 0, frameUrl: p.url, apply: form ? "" : p.apply, next: p.next, submit: p.submit, fields: p.fields, account: !!form?.result.account, closed: form || p.apply ? "" : top.closed,
    done: !form && !all.some((r) => r.result.password || r.result.submit) && (top.done || all.some((r) => r.result.done && r.result.fields === 0)), password: all.some((r) => r.result.password), login: all.filter((r) => r.result.password).map((r) => ({ frame: r.frameId, url: r.result.url, signup: r.result.signup }))[0], wall: all.some((r) => r.result.wall), sig: all.map((r) => r.result.sig).join("¦"), key: all.map((r) => r.result.key).join("¦"), grew: all.some((r) => r.result.grew), loading: tab.status !== "complete" };
}
// How long a page must hold still before it is believed. Longer when it still looks busy, or when being wrong would matter.
const CALM = 500;
function calmFor(p, g, was, quietNet) {
  if (g.loading || !(p.board || p.form || p.apply || p.next || p.submit || p.closed || p.done || p.wall || p.password)) return 5600;
  if (was && p.key === was) return 2000; // the same boxes as before the button was pressed: the site may still be saving
  if (g.busy || !quietNet || p.closed || p.done || p.wall || p.password || (p.apply && !p.form && (p.jd || "").length < 600)) return 1400;
  return CALM;
}
// Waits until the page has loaded and stopped changing. `from`: the page it must have moved on from. `was`: the boxes that page had.
async function settled(j, from = "", was = "", ms = 45000) {
  const now = () => performance.now(), end = now() + ms;
  let last = null, sig = null, since = 0, net = 0, netAt = 0, p = null, away = "", awayAt = 0;
  while (now() < end) {
    await sleep(120);
    if (!j.tab) throw stopped("You closed its tab");
    if (j.child) { j.tab = j.child; j.child = null; mine.add(j.tab); last = p = sig = null; from = was = ""; continue; }
    try {
      const g = await glance(j);
      if (g.sig !== sig) { sig = g.sig; since = now(); p = null; }
      if (g.net !== net) { net = g.net; netAt = now(); }
      if (g.empty || sig === from) { last = g; continue; }
      if (now() - since < CALM) continue;
      if (!p) {
        p = last = await look(j);
        // Reading it opened more of the description, it changed meanwhile, or it can't be read yet: wait for it to hold still again.
        if (p.empty || p.grew || p.sig !== sig) { sig = p.empty ? sig : p.sig; since = now(); p = null; continue; }
      }
      if (now() - since >= calmFor(p, g, was, now() - netAt > 400)) return p;
    } catch (e) {
      if (e.over || (e.needs && !j.redirect)) throw e;
      if (e.needs) { // it forwards to another site. A link may pass through several, so you're asked about the one where it comes to rest.
        const at = siteOf(j.redirect), t = await chrome.tabs.get(j.tab).catch(() => null);
        if (at !== away || t?.status !== "complete") { away = at; awayAt = now(); }
        if (now() - awayAt > 1500 || now() > end - 500) throw e;
      }
      if (/error page/i.test(e.message)) throw broken("The site didn't open");
      if (/permission|cannot access/i.test(e.message)) throw stopped("The browser doesn't let me read this site");
      if (/stopped responding/.test(e.message)) throw e;
      last = p = sig = null; // it was moving to another page
    }
  }
  return last && !last.empty ? look(j) : last; // time is up: whatever it shows now
}

// `look`: it may only have failed because the page was out of sight.
const stopped = (why, look = false) => Object.assign(new Error(why), { needs: true, look });
const broken = (why) => Object.assign(new Error(why), { broken: true });
// You said you applied while a job was still being worked on: every next step on it stops here.
const OVER = () => Object.assign(new Error("You applied"), { over: true });
// Closing a tab never takes a job off the list. Only you know whether you had sent it.
const gone = (j) => (j.strayed ? "Its tab now shows another job, so I left it alone. Open this one again." : j.reached || j.passed ? "Its tab is closed. Did you submit it?" : "Its tab is closed. Open it again, or skip it.");

// ---------- resume ----------
const EARLY = Symbol("early"); // asked for before the page is open, for a job whose resume is already built
async function getResume(j, jd) {
  if (j.over) throw OVER();
  if (j.resume) return j.resume;
  return (j.making ??= makeResume(j, jd).finally(() => { j.making = null; }));
}
// The website can't write with your ChatGPT plan, so it hands the job to your Mac. This waits for it, as long as the Mac is at work.
const macFor = (j) => ({ sleep, say: (text, state) => { if (state === "building") step(j, 40, 85, 75); else step(j, 35, 40, 20); say(j, text); }, tick: () => { if (j.over) throw OVER(); if (run.stop && !j.mine) throw stopped(run.why); } });
async function makeResume(j, jd) {
  const text = [j.jd, jd].filter(Boolean).sort((a, b) => b.length - a.length)[0] || "";
  const get = () => (hasResume(j) ? api : writeApi)("resume", { job_id: j.id, jd: jd === EARLY ? j.jd || "" : text.slice(0, 30000) });
  if (jd !== EARLY) { step(j, 30); say(j, hasResume(j) ? "Getting its resume" : "Waiting for its resume to be built"); }
  const r = hasResume(j) ? await get() : await build(() => { if (j.over) throw OVER(); if (run.stop && !j.mine) throw stopped(run.why); step(j, 32, 80, 75); say(j, "Building the resume. This can take a minute or two."); return get().catch((e) => { if (!e.waiting) throw e; return viaMac(j.id, e, macFor(j)).then(get); }); });
  run.cost += r.cost || 0;
  const file = { name: r.name, type: "application/pdf", data: toBase64(await api(`resume/${r.pdf_doc_id}`, null, { raw: true })), job: j.id, doc: r.pdf_doc_id, label: `${j.company}, ${j.title}` };
  // Keep personal uploads. Built documents are fetched by ID, never copied into the persistent cache.
  await files(async () => {
    const { resumes = [] } = await chrome.storage.local.get("resumes");
    if (resumes.some((x) => x.job)) await chrome.storage.local.set({ resumes: resumes.filter((x) => !x.job) });
  }).catch(() => toast("Couldn't clear cached copies. Check extension storage."));
  j.missing = r.missing || [];
  j.papers = r.papers || null;
  // The posting asks for a cover letter: have it written while the form opens.
  if (j.papers?.asks.letter && !j.papers.letter && mode() !== "resume") j.lettered = build(() => { if (run.stop && !j.mine) throw stopped(run.why); return letterFor(r.pdf_doc_id, { ...macFor(j), most: 35, say: () => {} }); }).then((l) => { j.papers.letter = l; }, () => { /* the form asks again, and says why */ });
  return (j.resume = file);
}

// ---------- one job ----------
const count = (...s) => [...jobs.values()].filter((j) => s.includes(j.state)).length;
const tally = () => { if (run.on && !run.stop && count("working")) $("#now").textContent = [`${count("working")} being filled`, line().length ? `${line().length} waiting for you` : ""].filter(Boolean).join(", "); };
// How far a job is, for its progress bar. A step with an unknown length moves towards `to` over about `secs`, and never gets there by itself.
const pct = (j) => { const a = j.at; return a ? Math.round(a.from + (a.to - a.from) * (1 - Math.exp((-2 * (Date.now() - a.since)) / (a.secs * 1000 || 1)))) : 0; };
function step(j, from, to = from, secs = 0) {
  if (j.at?.to === to) return;
  j.at = { from: Math.max(from, pct(j)), to: Math.max(to, pct(j)), secs, since: Date.now(), began: j.at?.began || Date.now() };
}
function meter(j) {
  j.meter ??= h("span", { className: "meter" }, h("progress", { max: 100, ariaLabel: `Progress for ${j.title}, ${j.company}` }), h("small"));
  const [bar, text] = j.meter.children, s = Math.round((Date.now() - (j.at?.began || Date.now())) / 1000);
  bar.value = pct(j); text.textContent = `${pct(j)}%${s > 4 ? ` · ${s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`}` : ""}`;
  return j.meter;
}
setInterval(() => { for (const j of jobs.values()) if (j.state === "working") meter(j); }, 1000);
const say = (j, text) => { j.note = text; if (!run.on) $("#now").textContent = `${j.company}: ${text}`; draw(); };
const saves = limit(1);
async function resend() {
  return saves(async () => {
    const conflicts = [];
    const { pending = {} } = await chrome.storage.local.get("pending");
    for (const [id, item] of Object.entries(pending)) {
      if (item.account !== account || !account || account !== await whose()) continue;
      try {
        await api("outcome", item.body);
        if (item.body.outcome === "not_sent") {
          history = history.filter(x => x.id !== item.body.job_id);
          await chrome.storage.local.set({ history });
          drawHistory();
          jobs.delete(item.body.job_id);
        }
      } catch (e) {
        if (![404, 409, 422].includes(e.status)) throw e;
        // The server refused this update. Never retry it against a different application.
        conflicts.push("Job " + id + " (" + item.body.outcome + "): " + e.message);
        jobs.delete(item.body.job_id);
      }
      delete pending[id];
      await chrome.storage.local.set({ pending });
    }
    return conflicts;
  });
}
async function record(j, state, note = "", log = true) {
  j.state = state; j.note = note; j.closedTab = false;
  draw();
  const body = { job_id: j.id, outcome: state, note: note.slice(0, 300), pdf_doc_id: j.attachedDoc || null };
  try {
    await saves(async () => {
      if (!account || account !== await whose()) throw new Error("Account changed. Refresh this list.");
      const { pending = {} } = await chrome.storage.local.get("pending");
      pending[j.id] = { account, body };
      await chrome.storage.local.set({ pending });
      await api("outcome", body);
      delete pending[j.id];
      await chrome.storage.local.set({ pending });
    });
    if (log) await keep(j).catch(() => toast("Saved in Job Radar. Browser history is full."));
    return true;
  } catch (e) {
    fresh = false; j.note = "Not confirmed. Refresh to retry. " + e.message;
    $("#conn").textContent = j.company + " · " + j.note;
    draw(); return false;
  }
}
// It looks closed, or it didn't open. That's a guess, and only you take a job off the list: it stays in line with the reason on it.
const LOOKED = "Looked closed: ", doubtOf = (r) => (r.state === "error" ? `Didn't open last time: ${r.note || "no reason given"}` : r.state === "needs" && r.note?.startsWith(LOOKED) ? r.note : "");
async function unsure(j, state, note) {
  j.left = j.tab;
  letGo(j);
  Object.assign(j, { state, note, ran: "unsure", pick: false, reached: false, passed: false, read: "", doubt: doubtOf({ state, note }) });
  await keep(j);
  j.state = "waiting"; j.note = ""; draw();
  try { await api("outcome", { job_id: j.id, outcome: state, note: note.slice(0, 300) }); } catch { /* the reason is on this page, and the job is still on the list */ }
}
// What happened on each form: questions and reasons only, never an answer.
let history = [];
async function keep(j) {
  if (["waiting", "working", "resume"].includes(j.state)) return;
  const row = { id: j.id, title: j.title, company: j.company, site: j.site2 || siteOf(j.url), at: Date.now(), state: j.state, note: j.note, pages: j.pages || [] };
  history = [row, ...history.filter((x) => x.id !== j.id)].slice(0, 60);
  await chrome.storage.local.set({ history });
  drawHistory();
}
async function park(j, why, look = false) {
  const t = j.tab ? await chrome.tabs.get(j.tab).catch(() => null) : null;
  j.parkUrl = t?.url || ""; j.retry = look && !!t && !t.active && j.tried !== t.url;
  if (j.retry) j.tried = t.url;
  j.since = j.rang = Date.now(); j.again = false;
  j.quiet = run.stop && !j.mine; // you pressed Stop: it's in the list, but nothing calls you to it
  await record(j, "needs", why);
}
// One reason ends the whole run, so it's told once, however many jobs run into it.
function halt(why) { if (run.stop) return; run.stop = true; run.why = "The run was stopped. Press Continue to go on."; $("#now").textContent = "Stopped: " + why; tell("needs", "The apply run stopped", why); }
async function guarded(j, work) {
  j.state = "working"; j.at = null; j.pasting = false; step(j, 5);
  try { await Promise.race([work(), new Promise((_, no) => { j.end = () => no(OVER()); })]); } catch (e) {
    if (j.over || e.over) return;
    if (await sentIt(j)) return applied(j);
    if (j.over) return;
    if (e.status === 402) return park(j, e.message);
    if ([401, 429].includes(e.status) || e.offline) { halt(e.message); j.state = "waiting"; j.note = ""; letGo(j); draw(); return; }
    if (j.tab && !(await chrome.tabs.get(j.tab).catch(() => null))) j.tab = null; // closed a moment ago
    if (j.opened && !j.tab && !e.broken) return record(j, "needs", gone(j));
    if (e.broken) return unsure(j, "error", e.message); // nothing for you to fix, so no pop-up
    await park(j, e.message, e.look);
  }
}

// Is the site already thanking you for this application? Only asked once the form was reached, so a job page can't look like it.
async function sentIt(j) { try { return !!(j.tab && (j.reached || j.passed) && (await look(j)).done); } catch { return false; } }

// The next job's address is looked up while this one is being filled.
function ahead(j) { if (j) j.found ??= api("resolve", { job_id: j.id }).catch(() => null); }

async function start(j) {
  j.inside = true;
  await guarded(j, async () => {
    say(j, "Finding the employer's own page");
    if (j.built && !j.resume) getResume(j, EARLY).catch(() => { /* asked for again when it's needed */ });
    const r = (await j.found) || (await api("resolve", { job_id: j.id }));
    j.found = null;
    Object.assign(j, { url: r.url, site: r.site, jd: r.jd });
    if (!r.url?.startsWith("https://")) throw broken("This job has no working link");
    // It turned out to be on a site another job is using: back in line until that one is done.
    if (!r.board && siteTaken(j)) { j.found = Promise.resolve(r); j.state = "waiting"; j.note = ""; return draw(); }
    if (r.board || isBoard(r.url)) {
      if (j.jd) await getResume(j, "");
      j.state = "board"; j.note = j.resume ? `Resume ready: ${j.resume.name}` : hasResume(j) ? "" : "I may not read this site. Open it and copy the description, then press Paste description to get a resume.";
      return draw();
    }
    j.agreed = []; j.terms = false;
    step(j, 10, 28, 12); say(j, "Opening the job and reading its description");
    await open(j, r.url);
    if (!await chrome.permissions.contains({ origins: [new URL(r.url).origin + "/*"] })) {
      j.redirect = r.url;
      throw stopped("Allow access to the employer site before filling.");
    }
    await go(j);
  });
  leave(j);
}

// Goes on from whatever page the job's tab is showing.
async function go(j, from = "") {
  let last = from, was = "", idle = 0, cookies = 0;
  for (let step = 0; step < 30; step++) {
    if (run.stop && !j.mine) throw stopped(run.why);
    const p = await settled(j, last, was);
    was = "";
    if (!p || p.empty) throw broken(p?.why || "The page never finished loading");
    if (p.board) { j.state = "board"; j.note = `The link led to ${siteOf(p.url)}`; return draw(); }
    if (!p.wall && cookies < 3 && (await refusesCookies()) && (await press(j, p.topDocument, "noCookies").catch(() => false))) { cookies++; last = ""; continue; }
    // Many sites send a closed job's link to their general careers page without saying so. Only the first page the link opens can tell:
    // once you've signed in or moved on, the application may well be at an address without the job's number.
    const landed = j.landing; j.landing = false;
    const ref = j.url?.match(/[0-9a-f]{8}-[0-9a-f-]{27}|\d{5,}/i)?.[0];
    if (landed && !j.passed && ref && !p.url.includes(ref) && !p.form && !p.apply && !p.password && !p.wall) p.closed ||= "the link leads to a general careers page";
    if (p.closed && !j.passed && !j.reached) return unsure(j, "needs", `${LOOKED}${p.closed}`);
    j.blocker = p.wall ? "human" : p.password ? "login" : "";
    if (p.wall) throw stopped("The site wants to check that you're human");
    if (p.done && (j.passed || j.reached)) return applied(j);
    if (p.password) { await signIn(j, p); last = ""; continue; }
    j.signing = ""; j.onForm = p.form;
    if (p.jd?.length > Math.max(300, j.reached || j.passed ? Infinity : (j.read || "").length)) j.read = p.jd; // the fullest version seen before the form
    if (mode() === "resume") { await getResume(j, p.jd); j.left = j.tab; letGo(j); j.ran = "resume"; j.pick = false; return finish(j, "waiting", ""); }
    if (p.form) {
      j.reached = true; // you may finish it yourself from here on
      const resume = await getResume(j, j.read || p.jd), left = await fill(j, p, resume);
      if (left.resumeBox) {
        j.attachedDoc = left.attachedDoc;
        if (left.resumeOn && left.attachedDoc !== resume.doc && !j.checkedFile) {
          j.checkedFile = true;
          throw stopped("Check the existing résumé. Continue only if it is the right document.");
        }
      }
      if (left.needs.length) throw stopped(`${left.needs.length} left for you: ${left.needs.slice(0, 3).join("; ")}`, left.left.some((x) => x.must && /didn't|^No option|cleared this/.test(x.why)));
      if (left.short && !j.extras) { j.extras = true; throw stopped(`${left.short} Add it yourself, or press Continue to go on without it.`); }
      if (left.extras && !j.extras) { j.extras = true; throw stopped(`The resume box also asks for your ${left.extras}. Add that, or press Continue to go on without it.`); }
      if (left.leftover && j.leftover !== left.leftover) { j.leftover = left.leftover; throw stopped(`The page also holds ${left.leftover}, from another application. Remove it there, then press Continue.`); }
      if (left.resumeBox && !left.resumeOn) throw stopped(`Add the resume yourself: ${resume.name}`);
      const now = await look(j);
      if (!now.next) return ready(j, p);
      j.passed = true;
      last = now.sig; was = now.key;
      say(j, "Going to the next page");
      if (!(await press(j, now.documentId, "openNext")) || (await moved(j, last)) === false) {
        const err = await press(j, now.documentId, "errors");
        throw stopped(err?.length ? `The site says: ${err.join(" ")}` : "The page didn't move on. Have a look at it.", !err?.length);
      }
      idle = 0; last = ""; j.looking = false;
      continue;
    }
    if (j.passed) { // past the form: a review page, or a page with nothing to fill
      if (p.next) { last = p.sig; was = p.key; await press(j, p.documentId, "openNext"); if (await moved(j, last)) { last = ""; continue; } }
      return ready(j, p);
    }
    if (p.apply && idle < 2) {
      await getResume(j, j.read || p.jd);
      say(j, `Pressing "${p.apply}"`);
      const r = await press(j, p.documentId, "openApply");
      if (r?.href) await chrome.tabs.update(j.tab, { url: r.href });
      idle++; was = p.key;
      if (!(await moved(j, p.sig, 8000))) last = ""; else last = p.sig;
      continue;
    }
    throw stopped("I couldn't find the application form or an Apply button on this page", true);
  }
  throw stopped("This application has more pages than expected");
}
async function press(j, documentId, what) { if (j.over) throw OVER(); if (!documentId) return false; return (await script({ target: { tabId: j.tab, documentIds: [documentId] }, func: (w) => globalThis.__jrPage[w](), args: [what] }))[0]?.result; }
async function moved(j, sig, ms = 15000) {
  for (const end = performance.now() + ms; performance.now() < end;) { await sleep(100); if (j.child || !j.tab) return true; try { if ((await glance(j)).sig !== sig) return true; } catch { return true; } }
  return false;
}
async function fill(j, p, resume) {
  if (j.lettered) { say(j, "Writing the cover letter this job asks for"); await j.lettered; j.lettered = null; }
  mustBeOurs(j, await chrome.tabs.get(j.tab));
  step(j, 88, 98, 25); say(j, "Filling the form");
  await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, files: ["lib/match.js", "fill.js"] });
  if (p.account && p.frame === 0) await newAccount({ tabId: j.tab, documentIds: [p.documentId] }, p.frameUrl).catch(() => false);
  const opts = { auto: true, source: j.source, country: countryOf(j.locations), places: j.locations, resume, papers: j.papers };
  const go = async () => (await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, func: async (o) => { try { return await globalThis.__jobFormFiller.run(o); } catch (e) { globalThis.__jobFormFiller?.showError(e.message); return { failed: e.message }; } }, args: [opts] }, 280000))[0]?.result;
  // You may finish the form and submit it yourself while it's still being filled.
  let busy = true;
  const watching = (async () => { while (busy) { await sleep(2500); if (busy && (await sentIt(j))) return "sent"; } })();
  const first = async () => { const r = await Promise.race([go(), watching]); if (r === "sent") throw stopped("You submitted it"); if (j.over) throw OVER(); return r; };
  let r;
  try { r = await first(); } finally { busy = false; }
  if (!r || r.failed) throw stopped(`I couldn't fill this page${r?.failed ? ` (${r.failed})` : ""}`);
  const more = async () => (await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, func: () => globalThis.__jobFormFiller.again() }))[0]?.result;
  if (r.needs.length && (await sleep(300), await more())) { const again = await go(); if (again && !again.failed) r = { ...again, filled: Math.max(again.filled, r.filled) }; } // some questions only appear after others are answered
  const page = { name: r.page, filled: r.filled, total: r.fields, left: r.left, covered: r.covered };
  j.agreed = [...new Set([...(j.agreed || []), ...(r.agreed || [])])];
  if (r.terms) j.terms = true;
  j.site2 = siteOf(p.frameUrl || p.url);
  j.pages = [...(j.pages || []).filter((x) => x.name !== page.name), page].slice(-12);
  return r;
}
// ---------- signing in ----------
// One password for many sites means a wrong guess could lock you out, so each site gets two tries at most per visit to this page.
const tries = new Map();
const YOURS = "Sign in or create an account on this site. I'll go on once you're in.";
const refusesCookies = async () => (await chrome.storage.local.get("profile")).profile?.cookies !== false;
async function signIn(j, p) {
  const { login } = await chrome.storage.session.get("login"), at = siteOf(p.login.url);
  const frame = await chrome.webNavigation.getFrame({ tabId: j.tab, frameId: 0 });
  if (p.login.frame !== 0 || !frame?.documentId || frame.url !== p.login.url) throw stopped(YOURS);
  const target = { tabId: j.tab, documentIds: [frame.documentId] };
  if (!canSignIn(p.login.url)) throw stopped(YOURS);
  if (!login?.email || !login?.password) throw stopped(`${YOURS} To have me sign in, add your job-site email and password on My details.`);
  await script({ target, files: ["lib/match.js", "lib/signin.js"] });
  const call = async (what, arg) => (await script({ target, func: (w, a) => globalThis.__jrSignIn[w](a), args: [what, arg ?? null] }))[0]?.result;
  const until = async (test, ms = 12000) => { for (const end = performance.now() + ms; performance.now() < end;) { await sleep(250); let q; try { q = await look(j); } catch { continue; } if (!q.empty && !q.loading && test(q)) return q; } return null; };
  const used = tries.get(at) || 0;
  if (used < 2 && !j.signedOut) {
    if (p.login.signup) { // most Workday sites show the sign-up form first
      say(j, "Looking for the sign-in form");
      if (await call("go", "in")) await until((q) => q.login && !q.login.signup);
    }
    if ((await call("mode").catch(() => "")) === "in") {
      say(j, "Signing in");
      tries.set(at, used + 1);
      if (await call("signIn", login)) {
        if (await until((q) => !q.password, 15000)) { tries.delete(at); return; }
      } else throw stopped(`I couldn't use this sign-in page. ${YOURS}`);
      const why = await call("says").catch(() => "");
      if (/(has been|is) (temporarily )?(locked|disabled)|too many|verify your/i.test(why || "")) throw stopped(`Sign in or ask the site for help. It says: ${why}`);
    }
  }
  // No account here yet, or a different password.
  j.signedOut = true;
  if ((await call("mode").catch(() => "")) === "in") { if (await call("go", "up")) await until((q) => q.login?.signup); }
  if ((await call("mode").catch(() => "")) === "up" && (await call("fill", login))) {
    j.signing = "made";
    const ticked = (await chrome.storage.local.get("profile")).profile?.agree && (await call("agree").catch(() => false));
    throw stopped("I couldn't sign in, so I filled in the sign-up form. If you're new here, " + (ticked ? "read the terms I ticked, then" : "read the terms, tick the box and") + " press Create Account. If you already have an account, sign in with its own password.");
  }
  throw stopped(`I couldn't sign in with your saved password. ${YOURS}`);
}
async function ready(j, p) {
  let n = 0;
  try {
    await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, files: ["lib/match.js", "fill.js"] });
    const opts = { auto: true, source: j.source, country: countryOf(j.locations), places: j.locations, resume: j.resume };
    const r = p.form ? null : (await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, func: async (o) => { const f = globalThis.__jobFormFiller; return f.isReview() ? (await f.run(o))?.review : null; }, args: [opts] }))[0]?.result;
    if (r) { n = r.wrong.length; j.pages = [...(j.pages || []).filter((x) => !x.review), { name: "Review", review: true, matched: r.ok.length, left: r.wrong.map((w) => ({ q: w.q, why: /^No answer/.test(w.why) ? w.why : "Differs from your details" })) }].slice(-12); }
    else await script({ target: { tabId: j.tab, documentIds: [p.documentId] }, func: () => globalThis.__jobFormFiller?.last() });
  } catch { /* the page can't be checked, so it's yours to read */ }
  j.passed = true; j.readyUrl = p.url; j.since = Date.now(); j.quiet = false;
  const look2 = n ? `${n} to check on the review page` : "";
  await record(j, "ready", [look2, j.terms ? "Open the terms or privacy link on the page and accept it if you agree" : "", j.agreed?.length ? `${j.agreed.length} terms or privacy box${j.agreed.length > 1 ? "es" : ""} ticked for you: read ${j.agreed.length > 1 ? "them" : "it"}` : "", j.resume ? `Resume: ${j.resume.name}` : ""].filter(Boolean).join(" · "));
}
const CONFIRMED = "The site confirmed your application";
async function applied(j) { await record(j, "applied", CONFIRMED); if (!line().length) ring("ready").catch(() => {}); }
function finish(j, state, note) { j.state = state; j.note = note; draw(); }

// You asked for this one, so it doesn't wait for a free place, only for another form on the same site.
function pressed(j, work, onSite = true) {
  j.busy = j.mine = true; j.quiet = false; j.later = 0;
  if (turn.id === j.id && !j.looking) turn.id = null; // you've done your part: on to the next one while this goes on by itself
  guarded(j, async () => {
    while (onSite && inside(j)) { say(j, "Waiting for the other form on this site"); await sleep(400); if (j.over) throw OVER(); }
    j.inside = onSite;
    await work();
  }).finally(() => { leave(j); j.busy = j.mine = j.looking = false; if (!run.on && !count("working")) $("#now").textContent = ""; draw(); });
  draw();
}
function resume(j) { if (["needs", "ready", "board"].includes(j.state) && !j.busy) pressed(j, () => { step(j, 10, 28, 12); say(j, "Reading the page"); return go(j); }); }
const ACTS = { continue: resume, later, skip: (j) => set(j, "skipped", ""), sent: (j) => markSent(j) };
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if ((m?.type === "jobhere" || m?.type === "build") && fromForm(from, chrome.runtime.id) && !isBanned(from.url)) { // the panel on a job's page: only ever about the job this page opened there
    const j = jobIn(from.tab?.id, from.tab?.url);
    if (m.type === "build" && j && !j.busy && j.state !== "working" && !hasResume(j)) { const no = buildFrom(j, m.jd); if (no) return void reply({ error: no }); }
    return void reply(j ? { id: j.id, title: j.title, company: j.company, built: hasResume(j), busy: j.state === "working", note: j.note, pct: pct(j) } : { none: true });
  }
  if (m?.type === "sleep") { sleep(Math.min(m.ms, 5000)).then(() => reply("awake")); return true; }
  const act = m?.type === "continue" ? "continue" : m?.type === "turn" && Object.hasOwn(ACTS, m.act) ? m.act : "";
  if (act === "continue") for (const j of jobs.values()) if (j.looking && j.tab === from.tab?.id) { j.looking = false; draw(); return; } // it's already going on
  if (act) for (const j of jobs.values()) if (j.tab && j.tab === from.tab?.id && ["needs", "ready"].includes(j.state)) ACTS[act](j);
});

// ---------- watching the tabs that wait for you ----------
async function continueJob(j) {
  if (j.redirect) {
    const origin = new URL(j.redirect).origin;
    if (!await chrome.permissions.request({ origins: [origin + "/*"] })) return;
    j.allowedOrigin = origin; j.redirect = null;
  }
  j.restored = false;
  resume(j);
}
async function watch() {
  for (;;) {
    await sleep(3000);
    if (turn.taken) await putBar(true); // the page may have been loaded again since
    for (const j of jobs.values()) {
      if (j.busy || j.restored || j.redirect || !fresh) continue;
      if (j.state === "board" && j.tab) {
        // Nothing on the board itself is read or pressed, only the tab's address.
        const t = await chrome.tabs.get(j.child || j.tab).catch(() => null);
        if (t && isWeb(t.url) && !isBoard(t.url) && t.status === "complete") { if (j.child) { j.tab = j.child; j.child = null; } resume(j); }
        continue;
      }
      if (!j.tab || !["needs", "ready"].includes(j.state)) continue;
      try {
        const p = await look(j);
        if (p.done && (j.passed || j.reached)) await applied(j);
        else if (j.state === "needs" && j.blocker && !p.wall && !p.password && !p.empty && !p.board && !p.loading) resume(j);
        else if (j.state === "needs" && j.signing === "made" && p.password && !p.login?.signup && !p.loading && p.sig !== j.madeSig) { j.madeSig = p.sig; j.signedOut = false; resume(j); } // your new account is made: sign in with it
        else if (j.state === "needs" && p.form && !p.loading && (p.url !== j.parkUrl || /^I couldn't find/.test(j.note))) resume(j); // you moved it on yourself
        else if (j.state === "needs" && j.id === turn.id && Date.now() - j.rang > 6e5 && !j.again && !(await here())) { j.again = true; tell("needs", `${j.company} is still waiting`, j.note, "turn"); }
      } catch { if (j.strayed && !j.tab) { j.note = gone(j); draw(); } /* otherwise the page is moving */ }
    }
  }
}

// ---------- the run ----------
const mode = () => $("#mode").value;
const parked = () => [...jobs.values()].filter((j) => j.tab && ["needs", "ready"].includes(j.state)).length;
const SETTLE = 400; // between two starts, so five pages don't load in the same instant
async function begin() {
  if (!fresh || loading || starting || run.on) return;
  const generation = loadId;
  const chosen = inOrder([...jobs.values()]).filter((j) => j.pick && j.state === "waiting");
  if (!chosen.length) return toast("Select at least one job first");
  // Asked from the button press itself, because the browser only allows the question then.
  const origins = [...new Set(chosen.filter((j) => j.url?.startsWith("https://") && !isBoard(j.url)).map((j) => new URL(j.url).origin + "/*"))];
  starting = true;
  let profile;
  try {
    if (origins.length && !(await chrome.permissions.request({ origins }))) return toast("Grant access to the selected employers to continue.");
    const { askMac } = await chrome.storage.local.get("askMac");
    if (askMac) { await chrome.storage.local.remove("askMac"); await chrome.permissions.request(LOCAL).catch(() => false); } // no is fine: the Mac still looks every hour
    ({ profile } = await chrome.storage.local.get("profile"));
    if (!fresh || generation !== loadId || run.on || account !== await whose()) return;
  } catch (e) { return toast(e.message); }
  finally { starting = false; }
  if (!profile?.basics?.firstName && mode() === "fill") return chrome.runtime.openOptionsPage();
  for (const j of chosen) j.ran = j.doubt = "";
  Object.assign(run, { on: true, stop: false, why: "Stopped by you. Press Continue to go on.", id: crypto.randomUUID(), cost: 0, all: chosen });
  ring("ready").catch(() => {});
  draw();
  const going = new Set();
  for (;;) {
    const left = chosen.filter((j) => j.state === "waiting" && !j.ran); // you may have skipped some while others were being filled
    if (run.stop || (!left.length && !going.size)) break;
    const space = room({ working: going.size, parked: parked(), width: +$("#width").value, cap: +$("#cap").value }), j = space ? nextJob(left, siteTaken) : null;
    if (j) {
      const p = start(j).finally(() => going.delete(p));
      going.add(p);
      ahead(left.find((x) => x !== j && x.state === "waiting" && !x.ran));
    } else if (left.length && !going.size) $("#now").textContent = space ? (left.some(held) ? `${left.length} more on a site you need to sign in to first.` : "Pausing between two forms on one site.") : `${parked()} forms are open and waiting for you. I'll go on when one is finished.`;
    await sleep(SETTLE);
  }
  await Promise.allSettled([...going]);
  run.on = false;
  if (run.stop && $("#now").textContent === "Stopping after this step") $("#now").textContent = "Stopped. The forms that were open are in the lists below.";
  const all = chosen.map((j) => j.state), n = (s) => all.filter((x) => x === s).length, ran = (s) => chosen.filter((j) => j.ran === s).length;
  const end = `${n("ready") + n("applied")} filled, ${n("needs")} need you, ${n("board")} to open yourself, ${ran("unsure")} looked closed or didn't open${ran("resume") ? `, ${ran("resume")} resumes built` : ""}.${run.cost ? ` Resumes cost $${run.cost.toFixed(2)}.` : ""}`;
  if (!run.stop) { $("#now").textContent = "Done. " + end; if (!line().length) tell("end", "Apply run finished", end); } // with forms still in line, the line itself keeps you going
  try { await api("summary", { run: run.id }); report = (await api("report?days=7")).jobs; } catch { /* the page already shows it */ }
  draw();
}

// ---------- the page ----------
let timer;
function toast(t) { $("#toast").textContent = t; $("#toast").classList.add("on"); clearTimeout(timer); timer = setTimeout(() => $("#toast").classList.remove("on"), 2500); }
const button = (t, onclick, cls = "") => h("button", { type: "button", textContent: t, onclick, className: cls });
const link = (j) => (isWeb(j.url) ? h("a", { href: j.url, target: "_blank", rel: "noreferrer", textContent: siteOf(j.url) }) : "");
// Built already, or not yet. A built one is used again at no cost.
const hasResume = (j) => !!(j.resume || (j.built ?? j.resume_id));
const tag = (j) => h("b", hasResume(j) ? { className: "tag yes", textContent: "Resume built" } : { className: "tag", textContent: "No resume yet" });
const row = (j, ...acts) => h("li", {}, h("span", {}, turn.id === j.id ? h("b", { className: "tag now", textContent: "Your turn" }) : "", turn.id === j.id ? " " : "", h("strong", { textContent: j.title }), ` · ${j.company}`, h("small", {}, [j.note, (j.locations || [])[0]].filter(Boolean).join(" · "), " ", link(j)), ["needs", "ready", "board"].includes(j.state) && jobs.has(j.id) ? tag(j) : ""), h("div", {}, ...acts));
// Straight from the list nothing was opened, so there is nothing to add to "What happened on each form".
const set = async (j, state, note) => { const log = j.state !== "waiting"; j.pick = false; j.state = state; letGo(j); if (!await record(j, state, note, log)) return; toast(state === "closed" ? "Marked as expired" : "Skipped"); };
const skip = (j) => button("Skip", () => set(j, "skipped", ""));
const expired = (j) => button("Already expired", () => set(j, "closed", "You marked it as expired"));
const again = (j) => { jobs.set(j.id, j); Object.assign(j, { state: "waiting", note: "", pick: false, over: false, ran: "", doubt: "", passed: false, reached: false, read: "", pasting: false }); report = report.filter((r) => r.id !== j.id); draw(); };
const back = (j) => button("Put back", async () => { jobs.set(j.id, j); if (await record(j, "needs", "Put back in the list", false)) again(j); });
// Marked as applied, but it never went out: Job Radar takes the application back too.
const unsent = (j) => button("I didn't send it", async () => {
  if (!await record(j, "not_sent", "", false)) return;
  history = history.filter((x) => x.id !== j.id); await chrome.storage.local.set({ history }); drawHistory();
  again(j); toast("Back in your list");
});
const sent = (j) => button("I applied", () => markSent(j));
async function markSent(j) {
  const log = j.state !== "waiting";
  jobs.set(j.id, j); j.over = true; j.pick = false; j.end?.();
  if (!await record(j, "applied", "You marked it as applied", log)) return;
  toast("Marked as applied in Job Radar");
}
// Builds this job's resume from a description you gave. Returns why not, or nothing.
function buildFrom(j, text) {
  const jd = typeof text === "string" ? text.trim().slice(0, 30000) : "";
  if (jd.length < 300) return "That's too short to build a resume from";
  j.jd = jd; if (j.box) j.box.value = jd;
  const was = j.state;
  pressed(j, async () => {
    // Without a resume the job stays where it is, with the reason and what you pasted, so you can try again.
    try { await getResume(j, ""); } catch (e) { if (e.over || e.offline || [401, 429].includes(e.status)) throw e; toast(e.message); return finish(j, was, e.message); }
    toast(`Resume ready for ${j.company}`);
    finish(j, was, `Resume ready: ${j.resume.name}`);
  }, false);
  return "";
}
// The job that was opened in this tab, also after it was given back to the list.
const jobIn = (tab, url) => (tab == null ? null : [...jobs.values()].find((j) => j.tab === tab || j.child === tab) || [...jobs.values()].findLast((j) => j.left === tab && !otherJob(j.url, url))) || null;
// On every job without a resume. The box is kept with its text, whatever else changes on this page.
const paste = (j) => (hasResume(j) ? [] : [j.pasting ? button("Build resume", () => { const no = buildFrom(j, j.box.value); if (no) toast(no); }, "go")
  : button("Paste description", () => { j.pasting = true; draw(); j.box.value ||= j.jd || j.read || ""; j.box.focus(); })]);
const withBox = (j, li) => { if (j.pasting && !hasResume(j)) li.append((j.box ??= h("textarea", { placeholder: "Paste the job description here", ariaLabel: "Job description", value: j.jd || "" }))); return li; };
// Each job's line is made once and used again until something on it changes. With hundreds of jobs, making them all at every
// keystroke is what made this page slow.
const lines = new WeakMap(); let onList = [];
const wordsOf = (j) => (j.words ??= [j.title, j.company, ...(j.locations || [])].join(" ").toLowerCase());
// The posted filter: one from the list, or your own number of hours or days. An empty or impossible number filters nothing.
const range = () => ($("#posted").value === "own" ? $("#ownN").value.trim() + $("#ownUnit").value : $("#posted").value);
const matches = (j) => { const q = $("#find").value.trim().toLowerCase(); return j.state === "working" || postedWithin(range(), j.posted_at) && (!$("#built").value || ($("#built").value === "yes") === hasResume(j)) && wordsOf(j).includes(q); };
const headings = new Map();
function draw() {
  checkpoint();
  takeTurns(); tally();
  if (document.activeElement?.tagName === "TEXTAREA") return; // don't wipe a description you're pasting
  const by = (...s) => [...jobs.values()].filter((j) => s.includes(j.state));
  const put = (id, list, make, empty = "") => { $("#" + id).replaceChildren(...(list.length ? list.map(make) : empty ? [h("li", { textContent: empty })] : [])); const s = $("#s-" + id); if (s && !empty) s.hidden = !list.length; };
  const queued = (state) => [...inLineOrder(by(state))].sort((a, b) => (b.id === turn.id) - (a.id === turn.id));
  put("needs", queued("needs"), (j) => withBox(j, row(j, ...(j.tab ? [button("Show", () => take(j).then(draw)), button(j.redirect ? "Allow " + siteOf(j.redirect) : "Continue", () => continueJob(j), "go")] : [button("Open again", () => reopen(j))]), ...paste(j), sent(j), skip(j), expired(j))));
  put("ready", queued("ready"), (j) => row(j.closedTab ? { ...j, note: gone(j) } : j, ...(j.tab ? [button("Show", () => take(jobs.get(j.id)).then(draw), "go")] : [button("Open again", () => reopen(j))]), sent(j), skip(j), expired(j)));
  put("boards", by("board"), (j) => withBox(j, row(j, button("Open", () => openBoard(j), "go"), ...paste(j), sent(j), skip(j), expired(j))));
  const waiting = inOrder(by("waiting", "working")), found = waiting.filter(matches);
  const item = (j) => {
    const about = [j.state === "working" ? j.note || "Working on it" : j.relevance != null ? `${j.relevance}% match` : "", age(j.posted_at), (j.locations || [])[0], j.board ? "you open this one" : "", ...(j.state === "waiting" ? [j.note, j.doubt] : [])].filter(Boolean).join(" · ");
    const key = [j.title, j.company, about, j.url, j.state, !!j.tab, hasResume(j), !!j.pasting].join("|"), had = lines.get(j);
    const line = had?.key === key ? had : make(j, about, key);
    if (line !== had) lines.set(j, line);
    line.box.checked = !!j.pick; line.box.disabled = run.on;
    return line.li;
  };
  const make = (j, about, key) => { const box = h("input", { type: "checkbox", onchange: (e) => { j.pick = e.target.checked; draw(); } }); return { key, box, li: withBox(j, h("li", {}, h("label", { className: "pick" }, box, h("span", {}, h("strong", { textContent: j.title }), ` · ${j.company}`,
    h("small", {}, about, " ", link(j)), j.state === "working" ? meter(j) : tag(j))), h("div", {}, ...(j.state === "waiting" ? paste(j) : []), sent(j), ...(j.state === "waiting" ? [skip(j), expired(j)] : j.tab ? [button("Show", () => { watching = j.id; show(j); })] : [])))) }; };
  const rows = [["working", "Working on it now"], ...GROUPS].flatMap(([key, name]) => { const of = found.filter((j) => (j.state === "working" ? "working" : group(j.posted_at)) === key); return of.length ? [{ name, count: of.length }, ...of] : []; });
  const heading = (x) => { const key = `${x.name}|${x.count}`; if (!headings.has(key)) headings.set(key, h("li", { className: "group" }, h("h3", { textContent: x.name }), h("small", { textContent: `${x.count} ${x.count === 1 ? "job" : "jobs"}` }))); return headings.get(key); };
  const now = rows.map((x) => (x.name ? heading(x) : item(x)));
  // Nothing moved, as when you tick a job: the list on the page is already right, and keeps your place in it.
  if (!now.length || now.length !== onList.length || now.some((li, i) => li !== onList[i])) put("list", now, (li) => li,
    waiting.length ? `None of the ${waiting.length} jobs match. Change the search, the posted date or the resume filter.` : "Nothing here. New jobs arrive from Job Radar.");
  onList = now;
  put("done", by("applied", "skipped"), (j) => row({ ...j, note: `${{ applied: "Applied.", skipped: "Skipped" }[j.state]}${j.note ? ` ${j.note}` : ""}` }, ...(j.state === "skipped" ? [sent(j), back(j)] : [unsent(j)])));
  const past = report.filter((r) => !jobs.has(r.id));
  put("closed", [...by("closed"), ...past.filter((r) => r.state === "closed")], (j) => row({ ...j, note: `Closed${j.note ? `: ${j.note}` : ""}` }, sent(j), back(j)), "None.");
  put("noticed", past.filter((r) => r.state === "applied" && r.note === CONFIRMED), (j) => row({ ...j, note: `Marked ${new Date(j.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` }, unsent(j)));
  const n = waiting.filter((j) => j.pick).length, unseen = waiting.filter((j) => j.pick && !matches(j)).length;
  const built = found.filter(hasResume).length;
  $("#count").textContent = `${n} selected${unseen ? ` (${unseen} not shown)` : ""}. ${found.length}${found.length < waiting.length ? ` of ${waiting.length}` : ""} jobs shown: ${built} have a resume, ${found.length - built} don't yet.${loadedAt ? ` List from ${new Date(loadedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` : ""}`;
  $("#start").disabled = run.on || !n || !fresh; $("#start").textContent = n ? `Start ${n} ${n === 1 ? "job" : "jobs"}` : "Start";
  // Where things stand, at the top and in the tab's own title, so it shows while you're on another tab.
  const you = by("needs").length, ready = by("ready").length;
  $("#sum").replaceChildren(...[["s-needs", you, you === 1 ? "needs you" : "need you", "hot"], ["s-ready", ready, "ready to submit", "good"], ["s-boards", by("board").length, "to open yourself", ""], ["s-list", waiting.length, "in line", ""], ["s-done", by("applied").length, "applied this session", ""]]
    .filter(([, c]) => c).map(([id, c, t, cls]) => h("a", { href: "#" + id, className: cls }, h("b", { textContent: c }), ` ${t}`)));
  document.title = you + ready ? `(${you + ready}) Apply queue` : run.on ? "Running, apply queue" : "Apply queue";
  const over = run.all.filter((j) => j.ran || !["waiting", "working"].includes(j.state)).length;
  $("#going").hidden = !run.on; $("#bar").max = run.all.length || 1; $("#bar").value = over; $("#far").textContent = `${over} of ${run.all.length}`;
  $("#stop").hidden = !run.on; $("#mode").disabled = $("#refresh").disabled = run.on;
  $("#notice").textContent = mode() === "fill" ? "Your resume and details are put into each employer's form. Some sites save them as they're filled in, before you submit." : "Opens each job, reads the description, builds the resume and adds it to this extension. No form is filled.";
}
async function openBoard(j) { await open(j, j.url, true); show(j); }
function reopen(j) { j.closedTab = false; j.passed = j.reached = false; j.state = "needs"; pressed(j, async () => { step(j, 10, 28, 12); say(j, "Opening the job and reading its description"); await open(j, j.url, true); await show(j); await go(j); }); }

// ---------- what happened ----------
const STATE = { applied: "Applied", ready: "Filled, waiting for you to submit", needs: "Needs you", closed: "Closed", error: "Didn't work", skipped: "Skipped", board: "Yours to open" };
const pageLine = (p) => p.review ? `Review page: ${p.matched} matched your details, ${p.left.length} to check` : `${p.name}: filled ${p.filled} of ${p.total}${p.covered ? " (the window was covered)" : ""}`;
const leftLine = (x) => `${x.q}${x.why ? ` (${x.why})` : ""}`;
function drawHistory() {
  $("#s-history").hidden = !history.length;
  $("#history").replaceChildren(...history.map((r) => h("li", {}, h("details", {}, h("summary", {}, h("strong", { textContent: r.title }), ` · ${r.company}`, h("small", { textContent: `${STATE[r.state] || r.state} · ${new Date(r.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}${r.note ? ` · ${r.note}` : ""}` })),
    ...(r.pages.length ? r.pages.map((p) => h("div", { className: "page" }, h("p", { textContent: pageLine(p) }), ...((p.left || []).length ? [h("ul", {}, ...p.left.map((x) => h("li", { textContent: leftLine(x) })))] : []))) : [h("p", { textContent: "No form was reached." })])))));
}
$("#h-copy").onclick = async () => {
  const lines = history.map(r => {
    const site = ["greenhouse.io", "lever.co", "ashbyhq.com", "myworkdayjobs.com", "icims.com", "smartrecruiters.com", "successfactors.com"]
      .find(domain => r.site === domain || r.site?.endsWith("." + domain)) || "other";
    const code = Object.hasOwn(STATE, r.state) ? r.state : "unknown";
    const steps = r.pages.map((p, i) => `${p.review ? "review" : "step " + (i + 1)}: ${p.left?.length || 0} unresolved`);
    return [site, code, ...steps].join(" | ");
  });
  await navigator.clipboard.writeText(`Job Form Filler ${chrome.runtime.getManifest().version}\n${lines.join("\n")}`);
  toast("Copied");
};
$("#h-clear").onclick = async () => { history = []; await chrome.storage.local.remove("history"); drawHistory(); };

// Which Job Radar account a kept list came from, so it is never shown to another one.
const whose = async () => { const { url, key } = await radar(); const { activeScope } = await chrome.storage.local.get("activeScope"); return url && key ? activeScope || [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url + key)))].slice(0, 8).join() : ""; };
let fresh = false, loading = false, starting = false, loadId = 0, loadedAt = 0, account = "", recovered = false; // Start waits for today's list, so a job you've dealt with elsewhere can't be opened from an old one
function checkpoint() {
  if (!recovered || !account) return;
  const tabs = [...jobs.values()].filter((j) => j.tab && ["working", "needs", "ready", "board"].includes(j.state))
    .map(({ id, tab, checkUrl, state, passed, reached, attachedDoc, allowedOrigin }) =>
      ({ id, tab, checkUrl, state, passed, reached, attachedDoc, allowedOrigin }));
  chrome.storage.session.set({ checkpoint: { account, tabs } }).catch(() => toast("Tab recovery unavailable."));
}
async function recover() {
  const { checkpoint: saved } = await chrome.storage.session.get("checkpoint");
  if (!saved || saved.account !== account) return;
  for (const item of saved.tabs) {
    const j = jobs.get(item.id), tab = await chrome.tabs.get(item.tab).catch(() => null);
    if (!j || !tab || tab.pendingUrl || !tab.url?.startsWith("https://") || item.checkUrl !== tab.url || otherJob(j.url, tab.url)) continue;
    mine.add(tab.id);
    Object.assign(j, item, { state: "needs", pick: false, restored: true, since: Date.now(), parkUrl: tab.url,
      note: "Recovered after reload. Review this tab before continuing." });
  }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.radar) location.reload();
});
async function loadKept() {
  const { list } = await chrome.storage.local.get("list");
  if (!list || Date.now() - list.at > 2 * 864e5 || list.who !== (await whose()) || fresh || jobs.size) return;
  for (const j of list.jobs) jobs.set(j.id, { ...j, state: "waiting", note: "", pick: false });
  $("#conn").textContent = "This is your list from last time. Checking Job Radar for new jobs.";
  draw();
}
async function load() {
  const gen = ++loadId;
  loading = true; fresh = false; $("#start").disabled = true;
  try {
    const owner = await whose();
    if (account && owner !== account) return location.reload();
    account = owner;
    const conflicts = await resend();
    const abroad = $("#abroad").checked, [q, r] = await Promise.all([api(`queue?order=newest&limit=5000${abroad ? "&abroad=true" : ""}`), api("report?days=7")]), was = new Map(jobs);
    if (account !== await whose() || gen !== loadId) return;
    if (!abroad) chrome.storage.local.set({ list: { at: Date.now(), who: account, jobs: q.jobs } }).catch(() => { /* only a head start for next time */ });
    jobs.clear();
    for (const j of was.values()) if (j.state !== "waiting" || (run.on && run.all.includes(j))) jobs.set(j.id, j);
    // A form left waiting from an earlier run starts again from its link.
    for (const j of q.jobs) if (!jobs.has(j.id)) jobs.set(j.id, Object.assign(was.get(j.id) || { pick: false }, j, { state: "waiting", note: "", words: undefined }));
    report = r.jobs;
    if (!recovered) { await recover(); if (gen !== loadId) return; recovered = true; }
    for (const r of report) { const j = jobs.get(r.id); if (j?.state === "waiting") j.doubt = doubtOf(r); }
    const { lastSync: s } = await chrome.storage.local.get("lastSync"), times = (await radar()).times || [];
    if (gen !== loadId) return;
    $("#conn").textContent = `Connected to Job Radar.${times.length ? ` Job sheets sync at ${times.join(" and ")}.` : ""}${s ? ` Last sync ${new Date(s.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}: ${s.error || `${s.new} new`}.` : ""}`;
    if (conflicts.length) $("#conn").textContent += " Check Pipeline. Changes refused for " + conflicts.join(" · ");
    if (gen === loadId) { fresh = true; loadedAt = Date.now(); }
  } catch (e) {
    if (gen === loadId) { fresh = false; $("#conn").textContent = e.message + " Refresh successfully before starting."; }
  } finally { if (gen === loadId) loading = false; }
  draw();
}
$("#start").onclick = begin;
$("#stop").onclick = () => { run.stop = true; draw(); $("#now").textContent = "Stopping after this step"; };
$("#sound").onclick = () => tell("needs", "This is the sound", "You'll hear this when a form needs you.");
$("#refresh").onclick = $("#abroad").onchange = load;
// A page left open keeps the list it started with. Coming back to it reads the list again, but never during a run or while you're typing.
const cameBack = () => { if (!document.hidden && loadedAt && Date.now() - loadedAt > 5 * 60000 && !loading && !starting && !run.on && document.activeElement?.tagName !== "TEXTAREA") load(); };
document.addEventListener("visibilitychange", cameBack); addEventListener("focus", cameBack);
$("#details").onclick = () => chrome.runtime.openOptionsPage();
$("#mode").onchange = draw;
$("#all").onclick = () => { let n = 0; for (const j of inOrder([...jobs.values()])) j.pick = j.state === "waiting" && !j.doubt && matches(j) && n++ < 5; draw(); };
$("#find").oninput = $("#built").onchange = draw;
const ranged = () => {
  const own = $("#posted").value === "own", bad = own && hoursIn(range()) === null;
  $("#own").hidden = !own; $("#ownN").setAttribute("aria-invalid", bad); $("#ownN").title = bad ? "Use a whole number, 1 or more" : "";
  if (!bad) chrome.storage.local.set({ posted: range() });
  draw();
};
$("#posted").onchange = () => { ranged(); if ($("#posted").value === "own") $("#ownN").select(); };
$("#ownN").oninput = $("#ownUnit").onchange = ranged;
$("#none").onclick = () => { for (const j of jobs.values()) j.pick = false; draw(); };
addEventListener("beforeunload", (e) => { if (run.on) e.preventDefault(); });
history = (await chrome.storage.local.get("history")).history || [];
drawHistory();
const range0 = (await chrome.storage.local.get("posted")).posted || "";
$("#posted").value = range0;
if (range0 && $("#posted").value !== range0 && hoursIn(range0) !== null) { // your own range from last time
  $("#posted").value = "own"; $("#own").hidden = false; $("#ownN").value = parseInt(range0, 10); $("#ownUnit").value = range0.endsWith("h") ? "h" : "d";
} else if (range0 && $("#posted").value !== range0) $("#posted").value = "";
const first = load();
await loadKept().catch(() => { /* the real list is on its way */ });
await first;
watch();
