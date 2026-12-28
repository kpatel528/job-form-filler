// The small note on the form that is yours right now: what it needs, how many wait behind it, and the way to the next one.
globalThis.__jrBar ??= (() => {
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const CSS = `:host{all:initial}section{position:fixed;left:12px;top:12px;z-index:2147483646;box-sizing:border-box;width:330px;max-width:calc(100vw - 24px);background:#fff;color:#22211f;border:2px solid #c77700;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.22);padding:10px 12px;font:14px/1.4 system-ui,sans-serif}
    section.good{border-color:#1f6b45}header{cursor:move;touch-action:none;display:flex;gap:8px;align-items:start}h2{font-size:15px;font-weight:650;margin:0;flex:1;overflow-wrap:anywhere}p{margin:5px 0 0;overflow-wrap:anywhere}small{display:block;margin-top:5px;color:#66645e;font-size:12px}
    div{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}button{font:inherit;border:1px solid #8b8981;background:#fff;color:inherit;border-radius:4px;padding:5px 10px;cursor:pointer}.go{background:#1f6b45;color:#fff;border-color:#1f6b45}.x{border:0;font-size:18px;line-height:1;padding:2px 6px}button:focus-visible{outline:2px solid #1d5fbf;outline-offset:1px}`;
  let host = null, shown = "", hidden = "", at = null; // at: where you dragged it to
  const drag = (head, box) => {
    const to = (x, y) => { at = [Math.max(4, Math.min(x, innerWidth - box.offsetWidth - 4)), Math.max(4, Math.min(y, innerHeight - box.offsetHeight - 4))]; box.style.left = `${at[0]}px`; box.style.top = `${at[1]}px`; };
    if (at) to(...at);
    head.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest("button")) return;
      e.preventDefault();
      const dx = box.offsetLeft - e.clientX, dy = box.offsetTop - e.clientY, move = (m) => to(m.clientX + dx, m.clientY + dy);
      const end = () => { for (const t of ["pointerup", "pointercancel"]) head.removeEventListener(t, end); head.removeEventListener("pointermove", move); };
      head.setPointerCapture(e.pointerId); head.addEventListener("pointermove", move);
      for (const t of ["pointerup", "pointercancel"]) head.addEventListener(t, end);
    });
  };
  return (o) => {
    const key = JSON.stringify(o);
    if (host?.isConnected && key === shown) return;
    host?.remove(); host = null; shown = key;
    if (!o || hidden === o.title + o.note) return;
    // Only a real press counts, never one made by the page's own code.
    const act = (text, what, cls = "") => h("button", { type: "button", textContent: text, className: cls, onclick: (e) => { if (e.isTrusted) chrome.runtime.sendMessage({ type: "turn", act: what }).catch(() => {}); } });
    host = document.createElement("div");
    const box = h("section", { className: o.good ? "good" : "" }, h("header", {}, h("h2", { textContent: o.title }), h("button", { type: "button", className: "x", textContent: "×", ariaLabel: "Hide this note", onclick: () => { hidden = o.title + o.note; host.remove(); } })), h("p", { textContent: o.note }));
    if (o.acts.length) box.append(h("div", {}, ...o.acts.map(([t, w]) => act(t, w, ["continue", "sent"].includes(w) ? "go" : ""))));
    box.append(h("small", { textContent: o.more }));
    box.setAttribute("role", "region"); box.setAttribute("aria-label", "Your turn");
    host.attachShadow({ mode: "closed" }).append(h("style", { textContent: CSS }), box);
    document.documentElement.append(host);
    box.querySelector("header").title = "Drag to move";
    drag(box.querySelector("header"), box);
  };
})();
