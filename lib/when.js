// How long ago a job was posted. Many sites give only a date, which arrives as midnight UTC. Use that timestamp consistently with Job Radar.
const HOUR = 36e5;
const dateOnly = (iso) => /T00:00(:00(\.0+)?)?(Z|\+00:00)$/.test(iso);
export function hoursAgo(iso, now = Date.now()) {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? null : Math.max(0, (now - t) / HOUR);
}
export const GROUPS = [["day", "Last 24 hours"], ["days", "1 to 3 days ago"], ["older", "Older than 3 days"], ["none", "No posting date"]];
export function group(iso, now) { const h = hoursAgo(iso, now); return h === null ? "none" : h <= 24 ? "day" : h <= 72 ? "days" : "older"; }
// "36h" and "2d" are hours and days. A bare number, as saved by earlier versions, is days. Anything else is no limit.
export function hoursIn(want) { const m = /^([1-9]\d{0,3})([hd]?)$/.exec(want || ""); return m ? m[1] * (m[2] === "h" ? 1 : 24) : null; }
// A job with no posting date can't be said to be recent, so only "any time" and "older" keep it.
export function within(want, iso, now) {
  const h = hoursAgo(iso, now), most = hoursIn(want);
  return want === "older" ? h === null || h > 72 : most === null || (h !== null && h <= most);
}
export function age(iso, now) {
  const h = hoursAgo(iso, now);
  if (h === null) return "";
  if (dateOnly(iso)) return `posted ${new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" })}`;
  return h < 1 ? "posted just now" : h < 24 ? `posted ${Math.floor(h)}h ago` : `posted ${Math.floor(h / 24)}d ago`;
}
// Newest group first. Inside a group: Canada, then jobs you clearly qualify for, then the best match.
export function inOrder(jobs, now = Date.now()) {
  const place = new Map(jobs.map((j) => [j, GROUPS.findIndex(([k]) => k === group(j.posted_at, now))])), at = (j) => place.get(j); // worked out once each, not at every comparison
  return [...jobs].sort((a, b) => at(a) - at(b) || !!a.international - !!b.international || (a.eligibility !== "ok") - (b.eligibility !== "ok") || (b.relevance ?? -1) - (a.relevance ?? -1));
}
