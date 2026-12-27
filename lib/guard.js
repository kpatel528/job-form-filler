// Who may talk to the background part, and what a page may add to the remembered answers.
// Only this extension's own code. Other extensions and websites have no way in (there is no externally_connectable either).
export const fromUs = (from, id) => !!from && from.id === id;
// Code running on a web page over http(s), not one of the extension's own pages.
export const fromForm = (from, id) => fromUs(from, id) && Number.isInteger(from.tab?.id) && /^https?:\/\//.test(from.url || "");

// Where the panel sits and how big it is: numbers only, whatever the page's side sends.
export function keepLayout(old, value) {
  const out = { ...old }, n = (v) => Number.isFinite(v) && v >= 0 && v < 20000;
  for (const k of ["page", "frame"]) {
    const v = value?.[k];
    if (v && ["l", "r"].includes(v.side) && [v.x, v.y, v.w].every(n) && (v.h === null || n(v.h))) out[k] = { side: v.side, x: Math.round(v.x), y: Math.round(v.y), w: Math.round(v.w), h: v.h === null ? null : Math.round(v.h) };
  }
  return out;
}

const key = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const MAX = 500;
export function mergeAnswers(saved, answers) {
  const out = [...saved];
  for (const x of Array.isArray(answers) ? answers.slice(0, 100) : []) {
    if (typeof x?.q !== "string" || typeof x.a !== "string" || !key(x.q) || !x.a.trim()) continue;
    const entry = { q: x.q.trim().slice(0, 400), a: x.a.slice(0, 5000) }, i = out.findIndex((y) => key(y.q) === key(entry.q));
    if (i >= 0) out[i] = entry; else out.push(entry);
  }
  return out.slice(-MAX); // the newest ones
}
