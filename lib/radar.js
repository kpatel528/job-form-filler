// Talks to your Job Radar with the extension key from its Settings. The key goes to that address and nowhere else.
export const cleanUrl = (u) => {
  if (!u) throw new Error("Add the address of your Job Radar first.");
  const x = new URL(/^https?:\/\//.test(u) ? u : "https://" + u);
  if (x.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(x.hostname)) throw new Error("The address must start with https://");
  return x.origin;
};
export const radar = async () => (await chrome.storage.local.get("radar")).radar || {};

export async function api(path, body, { raw = false, conn } = {}) {
  const { url, key } = conn || (await radar());
  if (!url || !key) throw new Error("Job Radar isn't connected yet. Add its key on the My details page.");
  let r;
  try {
    r = await fetch(url + "/api/ext/" + path, { method: body ? "POST" : "GET", credentials: "omit", cache: "no-store", redirect: "error",
      headers: { Authorization: "Bearer " + key, "X-JR": "1", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw Object.assign(new Error("Job Radar can't be reached. Check your internet connection."), { offline: true }); }
  if (!r.ok) {
    let msg = "";
    try { const d = (await r.json()).detail; msg = typeof d === "string" ? d : d?.message || ""; } catch { /* no message */ }
    throw Object.assign(new Error(r.status === 401 ? "Job Radar didn't accept the key. Make a new one in Settings, Extension." : msg || `Job Radar answered with an error (${r.status}).`), { status: r.status });
  }
  return raw ? r.arrayBuffer() : r.json();
}

export function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
