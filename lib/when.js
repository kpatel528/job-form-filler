// How long ago a job was posted. Many sites give only a date, which arrives as midnight UTC. Such a job counts as
// posted at the end of that day, the same rule Job Radar uses, so yesterday's jobs aren't called older than they may be.
const HOUR = 36e5;
const dateOnly = (iso) => /T00:00(:00(\.0+)?)?(Z|\+00:00)$/.test(iso);
export function hoursAgo(iso, now = Date.now()) {
  const t = Date.parse(iso || "");
  return Number.isNaN(t) ? null : Math.max(0, (now - t) / HOUR - (dateOnly(iso) ? 24 : 0));
}
export const GROUPS = [["day", "Last 24 hours"], ["days", "1 to 3 days ago"], ["older", "Older than 3 days"], ["none", "No posting date"]];
export function group(iso, now) { const h = hoursAgo(iso, now); return h === null ? "none" : h <= 24 ? "day" : h <= 72 ? "days" : "older"; }
export function within(want, iso, now) { const g = group(iso, now); return !want || (want === "3" ? g === "day" || g === "days" : want === "older" ? g === "older" || g === "none" : g === "day"); }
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
