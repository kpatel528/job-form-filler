// Several applications run side by side, but you are asked about one at a time. This decides which one is yours now, and which
// job may start next. It holds no page code, so it can be tested on its own.

// Problems come first, because they hold a form up. Finished forms wait to be read and submitted. Anything you put off goes last.
const place = (j) => (j.later ? 2 : j.state === "ready" ? 1 : 0);
export const inLineOrder = (list) => [...list].sort((a, b) => place(a) - place(b) || (a.later || 0) - (b.later || 0) || (a.since || 0) - (b.since || 0));
// Who is next. `laid`: the one you just put off. It isn't pushed at you again until something else has come up.
export const nextUp = (list, laid = null) => { const first = inLineOrder(list)[0]; return first && first.id !== laid ? first : null; };

// The next job that may start: the first in your order whose site isn't in use. Two forms on one site share a sign-in, so they take turns.
export const nextJob = (waiting, taken) => waiting.find((j) => !taken(j)) || null;
// Is there room for one more? `width`: how many are filled at once. `cap`: how many may be open in all, the ones waiting for you included.
export const room = ({ working, parked, width, cap }) => working < width && working + parked < Math.max(cap, width);

// At most `n` at once, in the order they were asked for.
export function limit(n) {
  let on = 0; const queue = [];
  const step = () => { while (on < n && queue.length) { on++; const { fn, yes, no } = queue.shift(); Promise.resolve().then(fn).then(yes, no).finally(() => { on--; step(); }); } };
  return (fn) => new Promise((yes, no) => { queue.push({ fn, yes, no }); step(); });
}
