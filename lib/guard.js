// Who may talk to the background part, and what a page may add to the remembered answers.
// Only this extension's own code. Other extensions and websites have no way in (there is no externally_connectable either).
export const fromUs = (from, id) => !!from && from.id === id;
// Code running on a web page over http(s), not one of the extension's own pages.
export const fromForm = (from, id) => fromUs(from, id) && Number.isInteger(from.tab?.id) && /^https?:\/\//.test(from.url || "");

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
