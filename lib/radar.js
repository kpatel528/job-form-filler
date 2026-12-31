// Talks to your Job Radar with the extension key from its Settings. The key goes to that address and nowhere else.
export const cleanUrl = (u) => {
  if (!u) throw new Error("Add the address of your Job Radar first.");
  const x = new URL(/^https?:\/\//.test(u) ? u : "https://" + u);
  if (x.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(x.hostname)) throw new Error("The address must start with https://");
  if (x.username || x.password) throw new Error("Use the server address without credentials.");
  return x.origin;
};
export const radar = async () => (await chrome.storage.local.get("radar")).radar || {};

export const MAC = "http://127.0.0.1:8765";
export function connectionKey(previous, url, typed) {
  if (!typed && previous.url !== url) throw new Error("Paste the key for this address. Keys never move between servers automatically.");
  return typed || previous.key;
}

export async function writeApi(path, body) {
  const conn = await radar();
  if (conn.mac && conn.url !== MAC) {
    const local = { url: MAC, key: conn.mac };
    try {
      const [site, writer] = await Promise.all([api("me", null, { conn }), api("me", null, { conn: local })]);
      if (!writer.writer || !site.pair || writer.pair !== site.pair) throw new Error("Check the Mac pairing in My details.");
      return await api(path, body, { conn: local });
    } catch (e) {
      if (e.offline || e.status === 401) throw new Error("Mac writer unavailable. Check Job Radar on this Mac and its pairing.");
      throw e;
    }
  }
  return api(path, body, { conn });
}

// Tells Job Radar on this Mac that a resume was asked for on the website. No key and no details go with it: the Mac looks in your own
// Job Radar. Without the permission, or with the Mac off, nothing happens here and the Mac finds it at its next hourly check.
export const LOCAL = { origins: ["http://127.0.0.1/*"] };
export async function wakeMac() {
  try {
    if (!(await chrome.permissions.request(LOCAL).catch(() => chrome.permissions.contains(LOCAL)))) return false;
    return (await fetch(MAC + "/api/advance/now", { method: "POST", headers: { "X-JR": "1" }, credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000) })).ok;
  } catch { return false; }
}

// The website handed this job to your Mac (`e` is what it said). Waits while the Mac is at work, and gives up soon if it isn't.
// `tick` runs before each look and may throw to stop waiting.
export async function viaMac(job, e, { sleep, what = "resume", most = 75, tick = () => {}, say = () => {} }) {
  // Only a button press may ask for the permission, so without it the next Start asks once.
  if (!(await wakeMac()) && !(await chrome.permissions.contains(LOCAL).catch(() => false))) await chrome.storage.local.set({ askMac: true });
  for (let i = 0, idle = 0; i < most; i++) {
    tick();
    const { state } = await api(`asked/${job}`);
    if (state === "ready") return;
    if (state === "failed") throw Object.assign(new Error(`Your Mac couldn't make this ${what}. Try again, or open it in Resume Studio.`), { needs: true });
    idle = state === "waiting" ? idle + 1 : 0;
    if (idle > 5) break;
    say(state === "building" ? `Your Mac is writing the ${what}. This can take a minute or two.` : `Asking your Mac to write the ${what}`, state);
    await sleep(6000);
  }
  throw Object.assign(new Error(e.message), { needs: true });
}
// The cover letter for a resume: the website's, or the one your Mac writes for it.
export async function letterFor(doc, opt) {
  const get = () => writeApi(`papers/${doc}/cover-letter`, {});
  try { return await get(); } catch (e) {
    if (!e.waiting || !e.job) throw e;
    await viaMac(e.job, e, { ...opt, what: "cover letter" });
    const { letter } = await api(`papers/${doc}`);
    if (!letter) throw new Error("Your Mac couldn't finish this cover letter. Look at the job in Job Radar.");
    return letter;
  }
}

export async function api(path, body, { raw = false, conn } = {}) {
  const { url, key } = conn || (await radar());
  if (!url || !key) throw new Error("Job Radar isn't connected yet. Add its key on the My details page.");
  let r;
  try {
    r = await fetch(url + "/api/ext/" + path, { method: body ? "POST" : "GET", signal: AbortSignal.timeout(/^(resume$|papers.*cover-letter)/.test(path) ? 285000 : path === "resolve" ? 90000 : 30000), credentials: "omit", cache: "no-store", redirect: "error",
      headers: { Authorization: "Bearer " + key, "X-JR": "1", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch (err) {
    const message = err.name === "TimeoutError" ? "Job Radar timed out. Check its status before retrying." :
      ["localhost", "127.0.0.1"].includes(new URL(url).hostname) ? "Open Job Radar on this Mac and check the local address and permission." : "Check the website address, permission and internet connection.";
    throw Object.assign(new Error(message), { offline: true });
  }
  if (!r.ok) {
    let msg = "", waiting = false, job = null;
    try { const d = (await r.json()).detail; waiting = d?.waiting === true; job = d?.job ?? null; msg = typeof d === "string" ? d : d?.message || ""; } catch { /* no message */ }
    throw Object.assign(new Error(r.status === 401 ? "Job Radar didn't accept the key. Make a new one in Settings, Extension." : msg || `Job Radar answered with an error (${r.status}).`), { status: r.status, waiting, job });
  }
  return raw ? r.arrayBuffer() : r.json();
}

export function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
