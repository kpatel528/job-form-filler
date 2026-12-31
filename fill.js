// Finds the fields on this page, fills the ones it is sure about, checks each one took, and lists the rest. It never presses Submit or Next.
// In an apply run (queue.js) it also attaches the resume built for that job, and reports what is left.
globalThis.__jobFormFiller ??= (() => {
  const M = globalThis.__jffMatch, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // A covered window's timers are slowed to one a second. The queue page keeps proper time, so ask it, and give the page itself longer too.
  const sleep = (ms) => (document.hidden && auto ? Promise.race([wait(ms), chrome.runtime.sendMessage({ type: "sleep", ms }).then((r) => (r === "awake" ? 0 : new Promise(() => {})), () => new Promise(() => {}))]) : wait(ms));
  const slack = () => (document.hidden ? 3 : 1);
  // Waiting for the page: go on the moment it changes, not after a fixed pause. These notices also arrive on time in a covered window.
  let stirred = 0, wake = [];
  const eye = new MutationObserver(() => { stirred = performance.now(); wake.splice(0).forEach((f) => f()); });
  const watchPage = () => eye.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const nudge = (ms) => Promise.race([new Promise((r) => wake.push(r)), sleep(ms)]);
  const breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // lets the page's own code run, without a timer
  // The first true answer from `test`, or its last one when the time is up.
  async function until(test, ms) {
    const end = performance.now() + ms * slack();
    for (;;) {
      const r = test(), left = end - performance.now();
      if (r || left <= 0) return r;
      await nudge(Math.min(left, 60));
      await sleep(8); // a page often changes in several small steps: look once for all of them
    }
  }
  // Until nothing has changed for `calm`, or `most` has passed.
  async function quiet(calm, most) {
    const from = performance.now(), end = from + most * slack();
    for (;;) { const now = performance.now(), still = now - Math.max(stirred, from); if (still >= calm || now >= end) return; await sleep(Math.min(calm - still + 2, end - now)); }
  }
  let fields = [], panel, profile, resumes, saved, listError = "", listed = false, asking = null, typed = "", auto = null, checked = null, built = [], inside = null;

  // ---------- reading the page ----------
  function* walk(root) {
    for (const el of root.querySelectorAll("*")) { yield el; if (el.shadowRoot && el !== panel) yield* walk(el.shadowRoot); }
  }
  const visible = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none"; };
  const shown = (el) => visible(el) || [...(el.labels || [])].some(visible) || (el.parentElement && ["radio", "checkbox"].includes(typeOf(el)) && visible(el.parentElement));
  const text = (el) => {
    if (!el) return "";
    const c = el.cloneNode(true);
    c.querySelectorAll("script,style,svg,select,option,textarea,button,[aria-hidden=true],[role=alert],[role=log],[role=listbox],[class*=error],[class*=dropdown-],[class*=visually-hidden]").forEach((x) => x.remove());
    return c.textContent.replace(/[\s\u00a0]+/g, " ").trim();
  };
  const referencedLabels = (el) => (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean)
    .map((id) => el.getRootNode().getElementById?.(id)).filter(Boolean);
  const byIds = (el) => referencedLabels(el).map(text).filter(Boolean).join(" ");
  const typeOf = (el) => (typeof el.type === "string" ? el.type.toLowerCase() : ""); // a <form> holding a box named "type" returns that box
  const CONTROL = "input:not([type=hidden]),select,textarea,[role=combobox],button[aria-haspopup=listbox]";

  // The words nearest above a control that belong to it and to no other control.
  function nearbyText(els, optionTexts = []) {
    let box = els[0];
    while (box && !els.every((e) => box.contains(e))) box = box.parentElement;
    for (let i = 0; i < 6 && box; i++, box = box.parentElement) {
      const others = [...box.querySelectorAll(CONTROL)].filter((c) => !els.includes(c) && !els.some((e) => e.contains(c) || c.contains(e)) && c.getAttribute("aria-hidden") !== "true" && c.tabIndex !== -1 && (shown(c) || typeOf(c) === "file"));
      if (others.length) return "";
      const lead = box.querySelector("legend,label:not(:has(input)),[class*=label],[class*=question],h3,h4");
      let t = lead && !optionTexts.includes(text(lead)) ? text(lead) : "";
      if (!t) { t = text(box); for (const o of optionTexts) if (o) t = t.replace(o, " "); t = t.replace(/\s+/g, " ").trim(); }
      if (t.length > 1) return t.slice(0, 400);
    }
    return "";
  }
  const optionLabel = (el) => text(el.labels?.[0]) || text(el.closest("label")) || byIds(el) || el.getAttribute("aria-label") || el.value || "";
  const labelOf = (el) => {
    const raw = ownLabel(el), own = tidy(raw), star = /required/i.test(raw) && !/[*✱]/.test(own) ? " *" : "";
    if (own && !EMPTY.test(own)) return own;
    const near = nearbyText([el]);
    const over = near && !EMPTY.test(near) ? near : above(el);
    // "Education" beside a box that says "School name" is the part of the form, not the question.
    return (el.placeholder && over.length < 40 && partNamed(over) ? el.placeholder : over) + star || el.placeholder || "";
  };
  const EMPTY = /^\W*((select|choose)( one| an option)?|search|attach|answer size should be [\d,. ]+ characters or less)?\W*(required)?\W*$/i; // words about the box, not the question
  // The text right above a box, however the page is built. Stops at the box before it, so it can't take another question's words.
  function above(el) {
    for (let x = el, i = 0; x && x !== document.body && i < 10; x = x.parentElement, i++) {
      for (let s = x.previousElementSibling; s; s = s.previousElementSibling) {
        if ([s, ...s.querySelectorAll(CONTROL)].some((c) => c.matches(CONTROL) && shown(c))) return "";
        const t = (s.innerText || "").replace(/[\s\u00a0]+/g, " ").trim();
        if (s.matches("h1,h2") || /indicates a required field/i.test(t)) return "";
        if (t.length > 2 && !EMPTY.test(t)) return t.slice(-700);
      }
    }
    return "";
  }
  // Workday's list buttons read out as "Question Select One Required".
  const tidy = (s) => s.replace(/(^|\s+)select one( required)?\s*$/i, (m) => (/required/i.test(m) ? " *" : "")).trim();
  const ownLabel = (el) => {
    return [...(el.labels || [])].map(text).filter(Boolean).join(" ") || byIds(el) || el.getAttribute("aria-label") || "";
  };
  // A site can hide its required asterisk from screen readers, so check the original label too.
  const needed = (f) => /[*✱]/.test(f.label) || [f.group, ...f.els].some((el) => el && (
    el.required || el.closest("[aria-required=true]") ||
    [...(el.labels || []), ...referencedLabels(el)].some((label) => /[*✱]/.test(label.textContent) || /required/i.test(label.className))))
    || !!f.el.closest("[class*=field i],fieldset,li")?.querySelector("[class*=required i]:not(input),abbr[title=required i]") || starBeside(f);
  // A bare star standing next to the name, in a box that holds only this one question.
  const starBeside = (f) => {
    for (let box = f.el.parentElement, i = 0; box && i < 8; box = box.parentElement, i++) {
      if ([...box.querySelectorAll(CONTROL)].some((x) => x.tabIndex !== -1 && !f.els.includes(x))) return false;
      if ([...box.querySelectorAll("span,abbr,em,i,b,strong,sup")].some((x) => !x.children.length && /^[*✱]$/.test(x.textContent.trim()))) return true;
    }
    return false;
  };

  // ---------- Workday's own controls ----------
  // A search box that opens a list, sometimes with lists inside it. What was chosen is shown as a tag beside the box, never in it.
  const PROMPT = "input[data-uxi-widget-type=selectinput],input[data-automation-id=searchBox],input[data-automation-id=monikerSearchBox],[data-automation-id=multiSelectContainer] input,[data-automation-id=multiselectInputContainer] input";
  const fieldBox = (el) => el.closest("[data-automation-id^=formField]") || el.closest("[data-automation-id=multiSelectContainer]") || el.parentElement;
  const pills = (el) => { const b = fieldBox(el), l = [...b.querySelectorAll("[data-automation-id=selectedItem]")]; return (l.length ? l : [...b.querySelectorAll("[data-automation-id=selectedItemList] li")]).map((x) => x.textContent.replace(/\s+/g, " ").trim()).filter(Boolean); };
  const DATE = "input[data-automation-id^=dateSection]";
  // Which part of the form a box is in, when the page says so.
  function partOf(el) {
    for (let x = el, i = 0; x && i < 14; x = x.parentElement, i++) {
      const s = `${x.id} ${x.getAttribute("data-fkit-id") || ""} ${x.getAttribute("data-automation-id") || ""} ${x.getAttribute("role") === "group" ? x.getAttribute("aria-labelledby") || "" : ""}`;
      if (/work-?experience/i.test(s)) return "job";
      if (/education/i.test(s)) return "edu";
    }
    return null;
  }

  function entryOf(el) {
    for (let x = el, i = 0; x && i < 14; x = x.parentElement, i++) {
      const m = `${x.id} ${x.getAttribute("data-fkit-id") || ""} ${x.getAttribute("data-automation-id") || ""} ${x.getAttribute("aria-labelledby") || ""}`.match(/(?:work-?experience|education)-(\d+)/i);
      if (m) return m[1];
    }
    return "";
  }

  function scan() {
    const out = [], done = new Set();
    // One odd element must never stop the rest of the form.
    for (const el of walk(document)) try { consider(el, out, done); } catch (e) { console.warn("Job Form Filler: skipped an element", e); }
    for (const f of out) f.required = needed(f);
    return out;
  }
  // Some upload boxes are only named on their button: "Upload resume".
  function fileButton(el) {
    for (let x = el.parentElement, i = 0; x && i < 5 && x.querySelectorAll("input[type=file]").length === 1; x = x.parentElement, i++) {
      const b = [...x.querySelectorAll("button,[role=button]")].map((y) => y.textContent.trim()).find((s) => /resume|\bcv\b|cover letter|transcript/i.test(s) && !/linked ?in|indeed|google|dropbox|autofill|remove|delete/i.test(s));
      if (b) return b;
    }
    return "";
  }
  // A box with its own Bold and Italic buttons: what you type sits in a small page of its own, and the real box behind it is hidden.
  function paper(el) {
    try { for (const x of el.parentElement.querySelectorAll("iframe")) if (visible(x) && x.contentDocument?.body?.isContentEditable) return x; } catch { /* another site's frame */ }
    return null;
  }
  const written = (f) => { const b = f.el.contentDocument?.body; return !b || b.classList.contains("placeholder") ? "" : b.innerText.trim(); };
  function write(f, v) {
    const { el, box } = f, b = el.contentDocument.body, tell = (x, ...types) => types.forEach((t) => x.dispatchEvent(new Event(t, { bubbles: true })));
    tell(el.contentWindow, "focus"); tell(b, "focus"); // the editor clears its own grey hint
    b.classList.remove("placeholder");
    b.replaceChildren(...v.split("\n").flatMap((line, i) => (i ? [b.ownerDocument.createElement("br"), line] : [line])));
    tell(b, "input", "keyup", "change", "blur"); tell(el.contentWindow, "blur");
    const kept = v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>"); // what such an editor stores
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, kept); fire(box, "input", "change");
  }
  function consider(el, out, done) {
    if (done.has(el) || el.disabled || el.readOnly) return;
    const tag = el.tagName, type = typeOf(el);
    // A trap for robots that people never see. Filling it would get the application thrown out.
    if (tag === "INPUT" && (/beecatcher|honeypot/i.test(`${el.getAttribute("data-automation-id")} ${el.name} ${el.id}`) || /robots only|leave (this )?(field )?(blank|empty)/i.test(ownLabel(el)))) return;
    if (tag === "INPUT" && el.matches(DATE)) {
      const box = el.closest("[data-automation-id=dateInputWrapper]") || fieldBox(el), parts = {};
      for (const x of box.querySelectorAll(DATE)) { done.add(x); parts[x.getAttribute("data-automation-id").match(/dateSection(Day|Month|Year)/)?.[1].toLowerCase()] = x; }
      if (!visible(box)) return;
      const b = fieldBox(el), l = b.querySelector("legend,label");
      out.push({ kind: "date", el, els: Object.values(parts), parts, label: text(l) || nearbyText(Object.values(parts)) });
      return;
    }
    if (tag === "INPUT" && type !== "hidden" && el.matches(PROMPT)) {
      fieldBox(el).querySelectorAll("input").forEach((x) => done.add(x));
      if (visible(fieldBox(el))) out.push({ kind: "prompt", el, els: [el], label: text(fieldBox(el).querySelector("label,legend")) || labelOf(el) });
      return;
    }
    // Yes/No drawn as two buttons
    if (el.getAttribute("role") === "group" || el.getAttribute("role") === "radiogroup") {
      let btns = [...el.querySelectorAll("button[aria-pressed],button[data-option],button[role=radio]")];
      // Circles drawn by the site, with no real radio box behind them. Their words may stand beside them.
      if (!btns.length && !el.querySelector("input[type=radio]")) btns = [...el.querySelectorAll("[role=radio]")];
      btns = btns.filter((b) => b.parentElement.closest("[role=group],[role=radiogroup]") === el); // a section can be a group too, with whole questions inside it
      if (btns.length >= 2 && (visible(btns[0]) || visible(btns[0].parentElement))) {
        // Only what belongs to these buttons: another question's list or text box in the same group is still to be read.
        el.querySelectorAll("input,button").forEach((x) => { if (btns.includes(x) || ["radio", "checkbox"].includes(typeOf(x)) || !visible(x)) done.add(x); });
        const opts = btns.map((b) => b.textContent.trim() || byIds(b) || b.getAttribute("aria-label") || (b.parentElement !== el ? text(b.parentElement) : text(b.nextElementSibling)));
        out.push({ kind: "buttons", el, els: btns, group: el, opts, label: byIds(el) || nearbyText([el], opts) });
      }
      return;
    }
    if (tag === "INPUT" && (type === "radio" || type === "checkbox")) {
      if (!shown(el)) return;
      const scope = el.closest("fieldset,[role=radiogroup],[role=group],ul") || el.form || document;
      const same = [...(el.name ? el.getRootNode().querySelectorAll(`input[type=${type}][name="${CSS.escape(el.name)}"]`) : [])];
      let els = same.length > 1 ? same : scope !== el.form && scope !== document ? [...scope.querySelectorAll(`input[type=${type}]`)] : [el];
      els = els.filter((x) => !done.has(x));
      els.forEach((x) => done.add(x));
      const opts = els.map(optionLabel), group = el.closest("[role=radiogroup],[role=group],fieldset");
      const single = els.length === 1 && type === "checkbox";
      const sharedGroup = group && els.every((x) => group.contains(x)) ? group : null;
      const legend = sharedGroup ? byIds(sharedGroup) || text(sharedGroup.querySelector("legend")) : "";
      out.push({ kind: single ? "tick" : type, el, els, group: sharedGroup, opts, label: single ? optionLabel(el) || nearbyText([el]) : legend || nearbyText(els, opts) || (type === "radio" ? above(el) : "") });
      return;
    }
    // SuccessFactors draws its upload boxes itself: the real one only appears in a pop-up, after a press on the plus.
    if (el.matches(".attachmentField") && visible(el) && !el.querySelector("input[type=file]")) { out.push({ kind: "file", slot: true, el, els: [el], label: text(el.querySelector("label")) || nearbyText([el]) }); return; }
    if (type === "file") { out.push({ kind: "file", el, els: [el], label: [nearbyText([el]), fileButton(el), byIds(el.closest("[role=group]") || el), text(el.labels?.[0]), el.name, el.id].join(" ") }); return; }
    if (tag === "TEXTAREA" && !visible(el) && paper(el)) { const page = paper(el); out.push({ kind: "rich", el: page, box: el, els: [page], label: ownLabel(el) || el.placeholder || nearbyText([page]) }); return; }
    const combo = el.getAttribute("role") === "combobox" || (tag === "BUTTON" && el.getAttribute("aria-haspopup") === "listbox");
    const plain = tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && !["hidden", "submit", "button", "image", "reset", "range", "color", "search"].includes(type)) || (tag === "INPUT" && combo);
    if ((!combo && !plain) || !visible(el) || el.getAttribute("aria-hidden") === "true" || (el.tabIndex === -1 && !combo) || /captcha/i.test(`${el.name} ${el.id}`)) return;
    if (/iti__search|filter/.test(`${el.id} ${el.className}`)) return;
    out.push({ kind: combo ? "combo" : tag === "SELECT" ? "select" : "text", el, els: [el], label: labelOf(el) });
  }

  // ---------- current value ----------
  const comboBox = (el) => el.closest("[class*=select__control],[class*=control]") || el.parentElement;
  const noSelection = (label) => /^(no selection|aucune s[ée]lection)\W*$/i.test(label.trim());
  function current(f) {
    const { el, els, kind } = f;
    if (kind === "text") return el.value.trim();
    if (kind === "rich") return written(f);
    if (kind === "prompt") return pills(el).join("; ");
    if (kind === "date") return els.every((x) => x.value.trim()) ? els.map((x) => x.value.trim()).join("/") : "";
    if (kind === "select") { const o = el.selectedOptions[0]; return !o || !o.value || noSelection(o.text) || /^(select|choose|please|--|-)|^$/i.test(o.text.trim()) ? "" : o.text.trim(); }
    if (kind === "radio" || kind === "checkbox") return els.flatMap((x, i) => (x.checked ? [f.opts[i]] : [])).join("; ");
    if (kind === "tick") return el.checked ? "yes" : "";
    if (kind === "buttons") return els.flatMap((x, i) => (x.getAttribute("aria-pressed") === "true" || x.getAttribute("aria-checked") === "true" || /_active|selected/.test(x.className) ? [f.opts[i]] : [])).join("; ");
    if (kind === "combo") {
      if (el.tagName === "BUTTON") { const t = el.textContent.trim(); return noSelection(t) || /^(select( one)?|choose.*|please select.*)?$/i.test(t) ? "" : t; }
      const t = (comboBox(el)?.querySelector("[class*=single-value],[class*=singleValue],[class*=multi-value__label]")?.textContent || el.value || "").trim();
      return noSelection(t) || /^(select( one| an option)?|please select|choose( one| an option)?)\W*$/i.test(t) ? "" : t;
    }
    return "";
  }

  // ---------- filling ----------
  const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
  function type(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
    el.focus();
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value); // the native setter, so React notices the change
    fire(el, "input", "change");
  }
  const press = (el) => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new (t.startsWith("p") ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, button: 0 })); el.click(); };
  const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: k, keyCode: { ArrowDown: 40, ArrowUp: 38, Escape: 27, Enter: 13 }[k], bubbles: true, cancelable: true }));

  function listOptions(el) {
    const id = el.getAttribute("aria-controls") || el.getAttribute("aria-owns"), root = el.getRootNode();
    const box = (id && root.getElementById?.(id)) || null;
    return [...(box || root).querySelectorAll("[role=option]")].filter((o) => visible(o) && o.getAttribute("aria-disabled") !== "true");
  }
  // The list, once it is there and has held still for a moment.
  async function settle(el, ms, before = "", calm = 50) {
    let last = "", since = 0;
    await until(() => {
      const now = listOptions(el).map((o) => o.textContent).join("|");
      if (now !== last) { last = now; since = performance.now(); }
      return now && now !== before && performance.now() - since >= calm;
    }, ms);
    return listOptions(el);
  }
  async function fillCombo(f, ans, k) {
    const { el } = f;
    const pick = async (opts) => {
      opts = opts.filter((o) => !noSelection(o.textContent));
      const i = M.choose(opts.map((o) => o.textContent.trim()), ans, k);
      if (i < 0) return false;
      const chosen = opts[i].textContent.trim();
      opts[i].scrollIntoView({ block: "nearest" });
      press(opts[i]);
      return !!(await until(() => { const c = current(f); return M.norm(c) === M.norm(chosen) || (c.length > 1 && (M.norm(chosen).includes(M.norm(c)) || M.norm(c).startsWith(M.norm(chosen)))); }, 640));
    };
    el.focus();
    press(el);
    const query = ans.city || ans.value, canSearch = el.tagName === "INPUT" && query && !ans.eeo && ans.yesno === undefined; // some lists stay empty until you type
    // SuccessFactors sends a list a hundred rows at a time. A shorter one is all there is, so searching it would find nothing new.
    const paged = el.matches("[class*=paginatedselect]");
    let opts = await settle(el, paged ? 3500 : canSearch ? 250 : 500);
    if (!opts.length && !paged && el.tagName !== "BUTTON") { key(el, "ArrowDown"); opts = await settle(el, canSearch ? 200 : 600); }
    if (await pick(opts)) return true;
    if (canSearch && !(paged && opts.length && opts.length < 95)) {
      const before = opts.map((o) => o.textContent).join("|");
      type(el, query);
      if (await pick(await settle(el, 3500, before, 120))) return true;
      type(el, "");
    }
    key(el, "Escape");
    if (paged) document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); // it closes on a press outside
    el.blur();
    return false;
  }

  // ---------- filling Workday's search lists ----------
  function promptRows() {
    const boxes = [...document.querySelectorAll("[data-automation-id=activeListContainer]")].filter(visible), root = boxes.at(-1) || [...document.querySelectorAll("[data-automation-widget=wd-popup]")].filter(visible).at(-1);
    if (!root) return [];
    const rows = [...root.querySelectorAll("[data-automation-id=promptOption],[data-automation-id=promptLeafNode]")].filter(visible);
    const list = rows.length ? rows.filter((x) => !rows.some((y) => y !== x && x.contains(y))) : [...root.querySelectorAll("[role=option]")].filter(visible);
    return list.filter((x) => x.getAttribute("aria-disabled") !== "true");
  }
  const rowName = (o) => (o.getAttribute("data-automation-label") || o.textContent).replace(/\s+/g, " ").trim();
  const rowKey = () => promptRows().map(rowName).join("|");
  const noneFound = () => [...document.querySelectorAll("[data-automation-widget=wd-popup],[data-automation-id=activeListContainer]")].some((x) => visible(x) && /^\W*no (items|results|matches|options)/i.test(x.textContent.trim()));
  // Waits for the list to stop changing, or for a choice to appear beside the box.
  async function rowsAfter(el, before, count, ms) {
    const from = performance.now();
    let last = null, since = from;
    const got = await until(() => {
      if (pills(el).length > count) return "chosen";
      const now = rowKey(), at = performance.now();
      if (now !== last) { last = now; since = at; }
      return (now && now !== before && at - since >= 200) || (!now && at - from > 600 * slack() && noneFound());
    }, ms);
    return got === "chosen" || rowKey() === before ? [] : promptRows();
  }
  function closePrompt(el) { key(document.activeElement || el, "Escape"); key(el, "Escape"); el.blur(); for (const t of ["mousedown", "mouseup"]) document.body.dispatchEvent(new MouseEvent(t, { bubbles: true })); }
  const unpick = async (el, name) => { const p = [...fieldBox(el).querySelectorAll("[data-automation-id=selectedItem],[data-automation-id=selectedItemList] li")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === name); const x = p?.querySelector("[data-automation-id=DELETE_charm],[data-automation-id*=delete i],[role=button],button"); if (x) { press(x); await until(() => !pills(el).includes(name), 300); } };
  // Chooses one thing. Returns true, or false with the box left as it was.
  async function pickPrompt(el, ans, k) {
    const had = pills(el), fresh = () => pills(el).find((x) => !had.includes(x));
    // Going down through lists inside lists, at most three deep.
    const down = async (rows, want = ans) => {
      for (let depth = 0; depth < 3 && rows.length; depth++) {
        const names = rows.map(rowName), i = M.choose(names, want, k), at = i >= 0 ? i : depth && rows.length === 1 ? 0 : -1;
        if (at < 0) return false;
        const before = rowKey(), target = rows[at];
        target.scrollIntoView({ block: "nearest" });
        press(target);
        rows = await rowsAfter(el, before, had.length, 2500);
        if (fresh()) return true;
      }
      return !!fresh();
    };
    const query = ans.value;
    // Short lists such as "How did you hear about us?" are read as they are; long ones are searched.
    if (k === "hear" || !query) {
      press(el); el.focus();
      let rows = await rowsAfter(el, "", had.length, 2500);
      if (!rows.length) { const icon = fieldBox(el).querySelector("[data-automation-id=promptIcon],[data-automation-id=promptSearchButton]"); if (icon) { press(icon); rows = await rowsAfter(el, "", had.length, 2500); } }
      return down(rows);
    }
    for (const q of M.wordings(query, k)) {
      press(el);
      await until(rowKey, 150);
      const before = rowKey();
      type(el, q);
      key(el, "Enter");
      el.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
      const rows = await rowsAfter(el, before, had.length, 4500), got = fresh();
      // A search with one result is chosen by the page itself, so make sure it's the right one.
      if (got) { if (M.choose([got], { ...ans, value: q }, k) === 0) return true; await unpick(el, got); }
      else if (await down(rows.length ? rows : promptRows(), { ...ans, value: q })) return true;
      if (el.isConnected && el.value) type(el, "");
    }
    return false;
  }
  async function fillPrompt(f, ans, k) {
    const { el } = f;
    if (k !== "skills") { const ok = await pickPrompt(el, ans, k); closePrompt(el); return ok || "No option clearly matches your answer"; }
    return fillSkills(f, ans.list.slice(0, 15));
  }

  // Skills are added one at a time: search, wait for that skill's own row, tick it, and see it ticked before the next search. Each search
  // asks Workday's server, so the old results can stay on screen for seconds; moving on too soon would lose the skill or cancel its tick.
  const oneOf = (names, s) => M.choose(names, { value: s }, "skills");
  const ticked = (row) => { const x = row.closest("[data-automation-id=promptLeafNode],[data-automation-id=menuItem],[role=option]") || row; return !!(x.matches("[aria-checked=true],[data-automation-checked=Checked]") || x.querySelector("input:checked,[aria-checked=true],[data-automation-checked=Checked]")); };
  const tickBox = (row) => (row.closest("[data-automation-id=promptLeafNode],[data-automation-id=menuItem],[role=option]") || row).querySelector("input[type=checkbox],[role=checkbox],[data-automation-id=checkboxPanel],[data-automation-id=checkbox]");
  // "added", "none" (the site says it has no such skill), "absent" (its list doesn't show it) or "stuck" (it's there, but the tick didn't hold).
  async function addSkill(el, s, patience) {
    let top = ""; // the first result, when none is exactly this skill but that one names it
    const had = pills(el), row = () => { const rows = promptRows(), names = rows.map(rowName), i = top ? names.indexOf(top) : oneOf(names, s); return i < 0 ? null : rows[i]; };
    const on = () => (top ? pills(el).includes(top) : oneOf(pills(el), s) >= 0) || (row() && ticked(row()));
    const takeTop = () => { const x = promptRows()[0], name = x && rowName(x); return name && M.topSkill(name, s) ? (closest.set(s, name), top = name) : ""; };
    press(el);
    await until(() => rowKey() || noneFound(), 200);
    const state = () => (noneFound() ? "none" : rowKey()), before = state(); // "No items" from the search before this one is old news too
    type(el, s);
    await sleep(80);
    key(el, "Enter");
    el.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
    let last = null, since = 0, changed = false, extra;
    for (const from = performance.now(); performance.now() - from < (changed ? 8000 : patience * 2 + 3000) * slack();) {
      if (on() || row()) break;
      // A search with one result is chosen by the page itself, so make sure it's the right one.
      extra = pills(el).find((x) => !had.includes(x));
      if (extra && M.topSkill(extra, s)) { closest.set(s, extra); return "added"; }
      if (extra) { await unpick(el, extra); return "absent"; }
      const now = state();
      changed ||= now !== before;
      if (!now || !changed || now !== last) since = performance.now();
      last = now;
      const held = performance.now() - since;
      if (now === "none" && before !== "none") { if (held >= 1500 * slack()) return "none"; } else if (held >= patience * slack()) { if (takeTop()) break; return "absent"; } // new results came, stayed put, and don't have it
      await nudge(60);
      await sleep(8);
    }
    if (!on() && !row()) return "absent";
    await sleep(60);
    for (let tries = 0; tries < 3 && !on(); tries++) {
      const r = row();
      if (!r) { await until(row, 1500); continue; }
      r.scrollIntoView({ block: "nearest" });
      press((tries && tickBox(r)) || r);
      await until(on, 2500);
    }
    if (!on()) return "stuck";
    await quiet(150, 300); // a list that redraws itself can drop the tick again
    return on() ? "added" : "stuck";
  }
  const closest = new Map(); // skill: the site's name for it, where that's not quite the same
  let absent = new Set(); // not searched for again on this page until you press Fill yourself
  async function fillSkills(f, all) {
    const { el } = f, seen = new Set(), stop = Date.now() + 120000, result = {}, there = (s) => oneOf(pills(el), s) >= 0 || pills(el).includes(closest.get(s));
    for (const patience of [1000, 2500]) { // whatever is missing after the first pass gets a second, slower one
      for (const s of all) {
        if (there(s) || seen.has(s) || absent.has(s) || result[s] === "none" || !el.isConnected || Date.now() > stop) continue;
        result[s] = await addSkill(el, s, patience);
        if (result[s] === "added" && !there(s)) seen.add(s); // ticked in the list, though its tag isn't shown
      }
    }
    if (el.isConnected && el.value) type(el, "");
    closePrompt(el);
    await quiet(80, 300);
    const missed = all.filter((s) => !there(s) && !seen.has(s)), none = missed.filter((s) => absent.has(s) || ["absent", "none"].includes(result[s])), rest = missed.filter((s) => !none.includes(s));
    none.forEach((s) => absent.add(s));
    const near = all.filter((s) => closest.has(s) && there(s)).map((s) => `${closest.get(s)} for ${s}`);
    f.note = [near.length && `Took the closest match: ${near.join(", ")}`, none.length && `Not found in this site's list: ${none.join(", ")}`, rest.length && `Please add yourself: ${rest.join(", ")}`].filter(Boolean).join(". ") || undefined;
    return missed.length < all.length || (rest.length ? "The form didn't accept your skills" : "None of your skills are in this site's list");
  }

  // Month, day and year in separate small boxes.
  async function setPart(el, n) {
    const right = () => +el.value === n && (!el.hasAttribute("aria-valuenow") || +el.getAttribute("aria-valuenow") === n);
    press(el);
    type(el, String(n));
    await until(right, 60);
    if (!right()) { el.value = String(n - 1); key(el, "ArrowUp"); el.click(); await until(right, 80); } // these boxes also count up with the arrow key
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    return +el.value === n;
  }
  async function fillDate(f, ans) {
    const { month, day, year } = f.parts, iso = ans.exact || (/^\d{4}-\d\d-\d\d$/.test(ans.value) ? ans.value : ""), d = iso ? iso.split("-").map(Number) : ans.date ? [+M.ym(ans.date).y, M.ym(ans.date).m] : null;
    if (!d) return "Needs an exact date";
    if (month && !d[1]) return "Your details only have the year";
    if (day && !d[2]) return "Needs an exact date";
    for (const [el, n] of [[month, d[1]], [day, d[2]], [year, d[0]]]) if (el && !(await setPart(el, n))) return "The form didn't accept the date";
    return true;
  }

  // Work Experience and Education start out empty on Workday, with an Add button for each entry.
  const opened = new WeakSet();
  // SuccessFactors: an empty Work Experience or Education section with its own "Add". Pressed only while the section is empty, once for each
  // job or school of yours, and never one that is a link to another page.
  async function addRows() {
    for (const [part, want, keys] of [["job", (profile.experience || []).filter((e) => e.isJob).length, ["jobTitle", "company"]], ["edu", (profile.education || []).length, ["school", "degree"]]]) {
      const box = () => [...document.querySelectorAll(".rcmFormSection")].find((x) => { const t = x.querySelector(":scope > .rcmFormSectionTopBar"); return t && partNamed(text(t)) === part; });
      const add = () => [...(box()?.querySelectorAll("a,button,[role=button]") || [])].find((x) => visible(x) && /^[^\p{L}]*add( another| row| item)?[^\p{L}]*$/iu.test(x.textContent) && !(x.tagName === "A" && /^https?:/i.test(x.getAttribute("href") || "")));
      const rows = () => { const s = box(), n = {}; if (s) for (const f of scan()) if (s.contains(f.el) || s.contains(f.el.getRootNode().host || null)) { const k = M.classify(f.label, { id: f.el.id, name: f.el.name })?.key; if (keys.includes(k)) n[k] = (n[k] || 0) + 1; } return Math.max(0, ...Object.values(n)); };
      if (!want || !add() || opened.has(box()) || rows()) continue;
      opened.add(box());
      for (let n = 0; n < Math.min(want, 5) && add(); n = rows()) {
        press(add());
        if (!(await until(() => rows() > n, 4000))) break;
        await quiet(100, 400);
      }
    }
  }
  async function addEntries() {
    if (!document.querySelector("[data-automation-id]")) { await addRows(); return addMore(); }
    for (const [part, title, want, probe] of [["job", /^(work |professional )?experience$|^employment( history)?$/i, (profile.experience || []).filter((e) => e.isJob).length, "jobTitle"], ["edu", /^education$/i, (profile.education || []).length, "school"]]) {
      const find = () => {
        for (const b of document.querySelectorAll("button")) {
          if (!visible(b) || !/^add( another)?$/i.test(b.textContent.trim())) continue;
          for (let x = b.parentElement, i = 0; x && i < 8; x = x.parentElement, i++) { const h = x.querySelector("h2,h3,h4,legend"); if (h) { if (title.test(text(h).replace(/\s*[*✱]\s*/g, "").trim())) return [b, x]; break; } }
        }
        return null;
      };
      let hit = find();
      if (!hit || opened.has(hit[1])) continue;
      opened.add(hit[1]);
      const count = () => scan().filter((f) => probe === M.classify(f.label, { id: f.el.id, name: f.el.name })?.key && partOf(f.el) !== (part === "job" ? "edu" : "job")).length;
      for (let n = count(); n < Math.min(want, 5) && hit; n = count()) {
        press(hit[0]);
        if (!(await until(() => count() > n, 3000))) break;
        await quiet(80, 200);
        hit = find();
      }
    }
  }

  function dateFor(el, ans) {
    const d = M.ym(ans.date);
    if (el.type === "month") return d.m ? ans.date : null;
    if (el.type === "date") return null; // the resume has no day, so don't make one up
    if (ans.value && /^20\d\d$/.test(ans.value) && ans.value !== ans.date) return ans.value;
    if (el.type === "number") return /year|yyyy/i.test(`${el.placeholder} ${el.name} ${el.id}`) ? d.y : null;
    if (/^mm ?\/ ?yyyy$/i.test(el.placeholder)) return d.m ? `${String(d.m).padStart(2, "0")}/${d.y}` : null;
    if (/^yyyy$/i.test(el.placeholder)) return d.y;
    return /[dj]{2}/i.test(el.placeholder) ? null : ans.value;
  }

  const dayFor = (el, [iso, y, m, d]) => {
    if (el.type === "date") return iso;
    const p = el.placeholder.toLowerCase();
    if (/^mm.dd.yyyy/.test(p)) return `${m}/${d}/${y}`;
    if (/^(dd|jj).mm.(yyyy|aaaa)/.test(p)) return `${d}/${m}/${y}`;
    return /^yyyy.mm.dd|^$/.test(p) || !/[dmy]{2}/.test(p) ? iso : null;
  };

  // A program goes in under its own name, or else under the nearest one on the list that you allow, and you're told.
  async function fillOne(f, ans, k) {
    if (k !== "field" || f.kind === "text") return putIn(f, ans, k);
    const own = f.kind === "prompt" ? [ans.value] : M.wordings(ans.value, k);
    let r;
    for (const v of [...own, ...(ans.also || [])]) {
      r = await putIn(f, { ...ans, value: v }, k);
      if (r === true) { if (!own.includes(v)) f.note = `${own.at(-1)} isn't in this list, so I chose ${v}. Please check it`; return true; }
      if (!/^No option clearly/.test(r)) return r;
    }
    return r;
  }
  async function putIn(f, ans, k) {
    const { el, els, kind } = f;
    if (kind === "prompt") return ans.yesno === undefined ? fillPrompt(f, ans, k) : "Left for you";
    if (kind === "date") return fillDate(f, ans);
    if (kind === "rich") { if (!ans.value) return "Left for you"; write(f, ans.value); await quiet(60, 300); return !!written(f) || "The form didn't accept your saved answer"; }
    if (kind === "text") {
      const wantsDay = el.type === "date" || /\b[dj]{2}\b/i.test(el.placeholder);
      const day = (k === "startDate" || (ans.exact && wantsDay)) && String(ans.exact || ans.value).match(/^(\d{4})-(\d\d)-(\d\d)$/);
      let v = day ? dayFor(el, day) : ans.date ? dateFor(el, ans) : ans.yesno !== undefined ? (ans.yesno ? "Yes" : "No") : ans.value;
      if (v === undefined) return "Not in your details yet";
      if (v === null) return "Needs an exact date";
      if (k === "salary" && (el.type === "number" || /numeric|numbers? only/i.test(f.label))) v = v.replace(/[^\d.]/g, "");
      if (el.type === "number" && !/^\d+(\.\d+)?$/.test(v)) return "Needs a number";
      if (k === "phone" && el.className.includes("iti")) v = v.replace(/^\+?1[\s.-]?(?=\(?\d{3})/, "");
      if (["jobLocation", "location"].includes(k) && el.maxLength > 0) while (v.length > el.maxLength && v.includes(",")) v = v.slice(0, v.lastIndexOf(",")).trim(); // "Toronto, Ontario, Canada" where only a few letters fit
      if (el.maxLength > 0 && v.length > el.maxLength) return `Your answer is longer than the ${el.maxLength} characters allowed`;
      type(el, v);
      await breath();
      const digits = (s) => s.replace(/\D/g, "");
      const ok = el.value === v || (k === "phone" && digits(el.value).endsWith(digits(v).slice(-10)));
      if (!ok) { type(el, ""); return "The form didn't accept your saved answer"; }
      f.want = el.value;
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      el.blur();
      return true;
    }
    if (kind === "select") {
      const options = [...el.options].filter((o) => !noSelection(o.text));
      const i = M.choose(options.map((o) => o.text), ans, k);
      if (i < 0) return "No option clearly matches your answer";
      el.selectedIndex = options[i].index;
      fire(el, "input", "change");
      return true;
    }
    if (kind === "combo") return (await fillCombo(f, ans, k)) || "No option clearly matches your answer";
    if (kind === "checkbox" && k === "termLengths") {
      const want = String(ans.value).match(/\d+/g) || [], hits = f.opts.flatMap((o, i) => (want.includes(o.match(/\d+/)?.[0]) ? [i] : []));
      for (const i of hits) if (!els[i].checked) { els[i].click(); await until(() => els[i].checked, 60); }
      return hits.length ? hits.every((i) => els[i].checked) || "The form didn't accept the click" : "No option clearly matches your answer";
    }
    if (kind === "tick") { if (!["currentJob", "relocate"].includes(k) || !ans.yesno) return "Left for you"; el.click(); return el.checked || "The form didn't accept the click"; }
    const i = M.choose(f.opts, ans, k);
    if (i < 0) return "No option clearly matches your answer";
    const target = els[i];
    target.click();
    await breath();
    if (!(await until(() => current(f), 80))) { press(target.closest("[role=radio],[role=checkbox]") || target.closest("label") || target); await until(() => current(f), 80); }
    return M.norm(current(f)) === M.norm(f.opts[i]) || "The form didn't accept the click";
  }

  // ---------- terms, privacy notices and "my information is true" ----------
  // Only with your switch on My details, only wording lib/match.js recognises, and always listed on the panel for you to read.
  const offered = new WeakSet();
  const mayAgree = (f) => {
    if (!profile.agree || offered.has(f.el)) return false; // you unticked it: it stays that way
    if (f.kind === "tick") return M.agreeable(f.label, above(f.el));
    if (f.kind === "checkbox") return f.opts.every((o) => M.agreeable(o));
    return f.key === "promise" && ["radio", "buttons", "select", "combo"].includes(f.kind) && M.agreeable(f.label);
  };
  async function agreeTo(f) {
    const no = "The form didn't accept the click";
    offered.add(f.el);
    try {
      if (!["tick", "checkbox"].includes(f.kind)) return await fillOne(f, { yesno: true, agree: true }, "agree");
      for (const x of f.els) if (!x.checked) { x.click(); await until(() => x.checked, 80); }
      return f.els.every((x) => x.checked) || no;
    } catch (e) { console.warn("Job Form Filler:", f.label, e); return no; }
  }
  const agreed = () => fields.filter((f) => f.state === "filled" && f.el.isConnected && (f.key === "promise" || (f.kind === "tick" && !["currentJob", "relocate"].includes(f.key))));

  // Preserve edits made while a slow upload or a second pass is in progress.
  const edited = new WeakSet();
  for (const event of ["input", "change"]) document.addEventListener(event, e => {
    if (e.isTrusted) edited.add(e.target);
  }, true);
  // ---------- the run ----------
  async function run(opts) {
    watchPage();
    try { return await fillPage(opts); } finally { eye.disconnect(); wake.splice(0).forEach((f) => f()); }
  }
  async function fillPage(opts) {
    auto = opts?.auto ? opts : opts === "again" ? auto : null;
    // The browser keeps the extension's storage away from code running in a page, so the background part hands over just this.
    const store = await chrome.runtime.sendMessage({ type: "details" });
    if (!store) throw new Error("The extension was updated. Reload this page and try again.");
    profile = store.profile || {}; resumes = store.resumes || []; saved = store.saved || []; useLayout(store.layout);
    if (auto && listed) sortResumes(); // the next page of the same run: these came fresh from storage, so match them to the job again
    if (auto && inside && inside.x.doc !== auto.resume?.doc) inside = null;
    if (!opts?.auto) absent = new Set();
    const mine = new Set(fields.filter((f) => f.state === "filled").map((f) => f.el));
    await openSections();
    fields = scan();
    checked = null;
    const usable = fields.filter((f) => f.kind !== "file");
    if (usable.length < 3 && isReview()) { checked = checkReview(); mark(); draw(); if (!auto) listBuilt().then(() => { if (checked) { checked = checkReview(); draw(); } }, () => {}); return { ...summary(), review: checked }; }
    // A page with a search box or a newsletter sign-up is not an application form.
    if (!auto && usable.length + (fields.length - usable.length) * 2 < 3) return 0;
    let attached = "", gave = 0;
    short = "";
    const looks = !auto && fields.some((f) => f.kind === "prompt" && M.classify(f.label)?.key === "skills"), theirs = auto ? auto.papers?.skills : looks ? await skillsHere() : null;
    if (theirs?.length) profile = { ...profile, basics: { ...profile.basics, skills: M.skillsFor(theirs, profile.basics?.skills) } };
    await addEntries();
    fields = scan();
    if (auto?.resume && fields.some(isResumeField) && !holdsFile()) {
      attached = auto.papers && needsPapers(auto.papers) ? await attachAll({ ...auto.resume, papers: auto.papers }) : await attach(auto.resume); gave = performance.now(); // the site can read it while the rest is filled in
      await breath();
      if (readsFile()) await resumeRead(gave); // its own entries come first, so nothing of yours is mixed into them
      fields = scan();
    }
    if (!auto && !looks) listed = false; // the panel asks Job Radar for the list itself, so the form never waits for it
    // Some forms redraw themselves after an answer, which loses the ones around it, or add a new question. Go over them again.
    for (let i = 0; ; i++) {
      const r = await finish(fields.filter((f) => f.kind !== "file"), mine, attached, gave);
      const redrawn = fields.some((f) => f.kind !== "file" && (!f.el.isConnected || (f.lost && i === 0))) || scan().length > fields.length;
      if (!redrawn || i === 2) return r;
      fields.forEach((f) => f.state === "filled" && mine.add(f.el));
      await quiet(150, 600);
      fields = scan();
    }
  }

  // Several sites read the resume and write their own version over the boxes. Give them time to, and say if they are still at it.
  const BUSY = /\b(analy[sz]ing|uploading|parsing|processing|reading|loading)\b[^.]{0,40}(\.\.\.|…|$)/i;
  function reading() {
    const f = fields.find(isResumeField), box = f?.el.isConnected && (f.el.closest("[class*=field i],[class*=upload i],[class*=resume i],[role=group],li") || f.el.parentElement);
    return !!box && ([...box.querySelectorAll("[aria-busy=true],[role=progressbar],progress,[class*=spinner i],[class*=loading i]")].some(visible) || BUSY.test((box.innerText || "").slice(0, 400)));
  }
  async function resumeRead(gave) {
    const from = gave + 1500 * slack();
    await until(() => performance.now() >= from && !reading(), 6000);
    await quiet(200, 800);
  }

  // The same answer, however the site spaces or punctuates it: (416) 555-0142 and 4165550142.
  const alike = (a, b) => { const [x, y] = [a, b].map((s) => M.norm(s).replace(/[^\p{L}\p{N}]/gu, "")); return x === y || (/^\d{10,}$/.test(x) && /^\d{10,}$/.test(y) && x.slice(-10) === y.slice(-10)); };
  // Is another pass worth it? Only when a question appeared since, or an answer you do have didn't go in.
  const again = () => fields.some((f) => f.tried && f.state === "needs" && f.el.isConnected && !current(f)) || scan().length > fields.length;

  // Parts of a form that are about something other than you and where you live. "Country" there is not your address.
  const PLACE = ["country", "province", "city", "location", "postal", "street"], WHAT = [...PLACE, "school", "degree", "field", "company", "jobTitle", "start", "end", "startYear", "startMonth", "endYear", "endMonth"];
  const ASIDE = /certificat|licen[cs]es?\b|designation|\bmobility\b|^languages?\b|language skills|\breferences?\b|\breferees?\b|awards?\b|publications?\b|emergency|volunteer/i;
  const partNamed = (name) => /^\W*(formal )?education|academic (background|history)/i.test(name) ? "edu" : /(work|employment|professional) (experience|history)|^\W*(experience\b|previous employment)/i.test(name) ? "job" : null;
  function sectionOf(el) {
    for (let x = el, i = 0; x && i < 24; x = x.parentElement || x.getRootNode().host, i++) {
      if (!x.matches(".rcmFormSection,fieldset,section,[role=group],[role=region]")) continue;
      const lead = x.querySelector(":scope > .rcmFormSectionTopBar,:scope > legend,:scope > h2,:scope > h3,:scope > h4,:scope > header,:scope > [class*=section-title],:scope > [class*=sectionTitle]"), name = byIds(x) || text(lead);
      if (!name || name.length > 60) continue;
      if (ASIDE.test(name)) return { aside: name };
      const part = partNamed(name);
      if (part) return { part };
    }
    return {};
  }
  // Big application pages start with their sections closed. The site's own "Expand all" opens them; nothing is answered or sent.
  async function openSections() {
    const b = [...document.querySelectorAll("[id$=_expandAllSections],a,button,[role=button]")].find((x) => visible(x) && /^\W*(expand all( sections)?|tout d[ée]velopper|d[ée]velopper toutes? les sections)\W*$/i.test(x.textContent));
    if (!b || (b.tagName === "A" && /^https?:/i.test(b.getAttribute("href") || ""))) return;
    const boxes = () => [...document.querySelectorAll(CONTROL)].filter(visible).length, before = boxes();
    b.click();
    await until(() => boxes() > before, before > 6 ? 500 : 4000);
    await quiet(100, 600);
  }
  const heading = () => [document.title, ...[...document.querySelectorAll("h1,h2,[class*=jobTitle]")].slice(0, 4).map((e) => e.textContent)].join(" ");

  // ---------- work history and schools a site wrote itself ----------
  // Some sites read the uploaded file and write what they found as jobs and schools. A transcript in that file turns into made-up jobs.
  const readsFile = () => /(^|\.)(ultipro\.(com|ca)|ukg\.(com|net))$/.test(location.hostname) || (!document.querySelector("[data-automation-id],.rcmFormSection") && [...document.querySelectorAll("h1,h2,h3,h4,h5,legend,[role=heading]")].some((x) => visible(x) && partNamed(text(x)) === "job"));
  const HISTORY = {
    job: { probe: "jobTitle", name: "company", mine: () => (profile.experience || []).filter((e) => e.isJob), of: (e) => [e.company, e.title], word: "work experience" },
    edu: { probe: "school", name: "school", mine: () => profile.education || [], of: (e) => [e.school, e.school], word: "education" },
  };
  const INROW = ["jobTitle", "company", "jobDescription", "jobLocation", "location", "city", "currentJob", "school", "degree", "field", "gpa", "start", "end", "startMonth", "startYear", "endMonth", "endYear", "startEnd", "qualification"];
  const words = (s) => M.norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(the|and|inc|ltd|corp|company|group|college|university|institute|school|polytechnic|of)$/.test(w));
  const like = (a, b) => { const x = words(a), y = words(b); return !!M.norm(a) && (M.norm(a) === M.norm(b) || x.some((w) => y.includes(w))); };
  // Each entry on the page: its boxes, and whose it is. "mine" is in your details, "blank" is empty, "odd" is neither.
  function historyRows(fs) {
    const all = fs.filter((f) => f.kind !== "file").map((f) => ({ f, key: M.classify(f.label, { name: f.el.name, id: f.el.id, type: f.el.type })?.key || (/^\W*(company|organi[sz]ation|employer)\b.{0,30}$/i.test(f.label) ? "company" : null) }));
    const probes = all.filter((x) => ["jobTitle", "school"].includes(x.key)), others = [...all.filter((x) => x.key && !INROW.includes(x.key)).map((x) => x.f), ...fs.filter((f) => f.kind === "file")], out = [];
    for (const [part, H] of Object.entries(HISTORY)) {
      const list = H.mine(), taken = new Set();
      const rows = probes.filter((x) => x.key === H.probe && !entryOf(x.f.el) && !x.f.el.closest(".rcmFormSection")).map((x) => {
        let box = x.f.el;
        while (box.parentElement && box.parentElement !== document.body && !probes.some((y) => y !== x && box.parentElement.contains(y.f.el)) && !others.some((f) => box.parentElement.contains(f.el))) box = box.parentElement;
        const cells = [], seen = { month: 0, year: 0 };
        for (const y of all) if (box.contains(y.f.el)) {
          let k = y.key; // "Month" and "Year" alone: the first pair is the start, the second the end
          const unit = !k && y.f.label.match(/^\W*(month|year)\b/i)?.[1].toLowerCase();
          if (unit) k = ["start", "end"][seen[unit]++] + (unit === "month" ? "Month" : "Year");
          if (["location", "city"].includes(k)) k = part === "job" ? "jobLocation" : null;
          if (part === "edu" && k === "jobDescription") k = "none"; // yours to write
          if (!k && /^\W*notes?\W*$/i.test(y.f.label)) k = part === "job" ? "jobDescription" : "eduNote";
          if (k && !/undefined/.test(k)) cells.push({ f: y.f, key: k });
        }
        return { part, box, cells };
      }).filter((r) => r.cells.some((c) => /^(start|end)|^jobDescription$/.test(c.key)));
      for (const r of rows) {
        const v = (k) => { const c = r.cells.find((x) => x.key === k); return c ? current(c.f) : ""; }, name = r.cells.find((c) => c.key === H.name), title = v(H.probe);
        r.title = v(H.name) || title || v("jobDescription").slice(0, 40);
        const i = list.findIndex((e, n) => !taken.has(n) && (v(H.name) ? like(v(H.name), H.of(e)[0]) : like(title, H.of(e)[1])));
        if (i >= 0) { r.is = "mine"; r.n = i; taken.add(i); }
        else if (!["jobTitle", "company", "school", "degree", "field", "jobDescription", "qualification", "eduNote", "startEnd"].some(v)) r.is = "blank";
        else r.is = r.cells.some((c) => edited.has(c.f.el)) || (name && ours.has(name.f.el)) ? "yours" : "odd"; // you typed in it, or I did
      }
      for (const r of rows) if (r.is === "blank") { const i = list.findIndex((_, n) => !taken.has(n)); r.n = i < 0 ? list.length : i; if (i >= 0) taken.add(i); }
      out.push(...rows);
    }
    return out;
  }
  // Skills listed one by one beside their box, each with its own ×.
  function skillTags(el) {
    let box = el;
    const near = (x) => [...x.querySelectorAll("button,a,[role=button]")].filter((b) => visible(b) && /^[×✕✖x]$/i.test(b.textContent.trim()) && !b.closest("[role=dialog],.modal"));
    for (let i = 0; i < 8 && box.parentElement && box.parentElement !== document.body && near(box).length < 1; i++) box = box.parentElement;
    if (fields.some((f) => f.el !== el && box.contains(f.el) && !/skill/i.test(f.label) && !f.el.closest("li") && ["firstName", "email", "jobTitle", "school"].includes(M.classify(f.label)?.key))) return [];
    const all = near(box);
    return all.map((b) => {
      let x = b.parentElement;
      while (x.parentElement && x !== box && !text(x).replace(/[×✕✖]/g, "").replace(/skill level/i, "").trim()) x = x.parentElement;
      return all.some((y) => y !== b && x.contains(y)) ? null : { b, name: text(x).replace(/[×✕✖]/g, "").replace(/skill level.*$/i, "").trim() };
    }).filter((t) => t?.name && t.name.length < 60);
  }
  const plainWord = (s) => M.norm(s).replace(/[^\p{L}\p{N}+#]/gu, "").replace(/s$/, "");
  // The site guessed these from the file, and your details don't have them.
  function oddSkills() {
    const f = fields.find((x) => x.key === "skills" && x.kind === "text" && x.el.isConnected), know = String(profile.basics?.skills || "").split(/[,;\n()/]/).map(plainWord).filter(Boolean);
    if (!f || !know.length) return [];
    return skillTags(f.el).filter((t) => { const n = plainWord(t.name); return !know.some((k) => k === n || (n.length > 3 && k.includes(n)) || (k.length > 3 && n.includes(k))); });
  }
  // Only because you pressed its button, and only the ones you were shown.
  async function dropSkills(names) {
    for (const name of names) {
      const t = oddSkills().find((x) => x.name === name), n = t && skillTags(fields.find((x) => x.key === "skills").el).length;
      if (!t) continue;
      press(t.b);
      if (!(await until(() => { const f = fields.find((x) => x.key === "skills"); return !f.el.isConnected || skillTags(f.el).length < n; }, 2000))) return draw(`The page kept ${name}. Remove the rest there with their × buttons.`);
    }
    draw("Those skills are off the form.");
  }
  let odd = [], ours = new WeakSet();
  const placedIn = new WeakSet(), grown = new Set(); // boxes of one job or school, never remembered as an answer; parts that got their extra entries
  // "Add Education" under entries that are already on the page: one more for each school or job of yours that has none. Never twice, in case you delete one.
  async function addMore() {
    for (const [part, H] of Object.entries(HISTORY)) {
      const rows = () => historyRows(scan()).filter((r) => r.part === part), want = Math.min(H.mine().length, 5), name = part === "edu" ? /^\W*add (another )?(education|school)\W*$/i : /^\W*add (another )?((work )?experience|employment|job)\W*$/i;
      const add = () => [...document.querySelectorAll("a,button,[role=button]")].find((x) => visible(x) && name.test(x.textContent.replace(/\s+/g, " ").trim()) && !(x.tagName === "A" && /^https?:/i.test(x.getAttribute("href") || "")));
      if (grown.has(part) || !add() || !rows().length) continue;
      grown.add(part);
      for (let now = rows(); now.filter((r) => ["mine", "blank"].includes(r.is)).length < want && now.length < 8 && add(); ) {
        const had = now.length;
        press(add());
        if (!(await until(() => rows().length > had, 3000))) break;
        await quiet(80, 300);
        now = rows();
      }
    }
  }
  const oddLine = (part) => { const rows = odd.filter((r) => r.part === part); return rows.length ? `${rows.length} ${HISTORY[part].word} ${rows.length > 1 ? "entries that aren't" : "entry that isn't"} in your details` : ""; };
  const oddParts = () => Object.keys(HISTORY).filter(oddLine);
  // The site's own Remove button inside one entry, never one that is a link to another page or about a file.
  const removeIn = (box) => [...box.querySelectorAll("*")].find((b) => {
    if (!(b.matches("button,a,[role=button],input[type=button]") || /-BUTTON$/.test(b.tagName)) || !visible(b) || (b.tagName === "A" && /^https?:/i.test(b.getAttribute("href") || ""))) return false;
    const said = [b.textContent, b.value, b.getAttribute("aria-label"), b.title].map((x) => (x || "").trim()).filter(Boolean).join(" "), marks = [b, ...b.querySelectorAll("*")].map((x) => `${x.getAttribute("class") || ""} ${x.getAttribute("data-automation") || ""} ${x.id}`).join(" ");
    return !/resume|file|document|attachment|account|profile/i.test(said) && (/\b(remove|delete|supprimer)\b/i.test(said) || (!/[\p{L}]{2}/u.test(said) && /remove|delete|trash/i.test(marks)));
  });
  // Only because you pressed its button: your own jobs go in, and entries that aren't yours are removed with the site's own button.
  async function useMine(part) {
    const H = HISTORY[part], rows = () => historyRows(scan()).filter((r) => r.part === part), had = new Set(rows().filter((r) => r.is === "mine").map((r) => r.n));
    const room = H.mine().length - had.size;
    let stuck = 0;
    for (let guard = 0; guard < 40; guard++) {
      const odds = rows().filter((r) => r.is === "odd"), total = rows().length;
      if (odds.length <= Math.max(0, room - rows().filter((r) => r.is === "blank").length)) break;
      const b = removeIn(odds.at(-1).box), before = new Set([...document.querySelectorAll("[role=dialog],[role=alertdialog],.modal")].filter(visible));
      if (!b) { stuck = odds.length; break; }
      press(b);
      const asked = () => [...document.querySelectorAll("[role=dialog],[role=alertdialog],.modal")].find((d) => visible(d) && !before.has(d) && /remove|delete/i.test(d.textContent));
      await until(() => rows().length < total || asked(), 3000);
      const yes = rows().length === total && asked() && [...asked().querySelectorAll("button,[role=button]")].find((x) => visible(x) && /^(yes|ok|remove|delete|yes, (remove|delete))$/i.test(x.textContent.trim()));
      if (yes) press(yes);
      if (!(await until(() => rows().length < total, 3000))) { stuck = odds.length; break; }
      await quiet(80, 300);
    }
    // What is left is written over with your own, whole entries only, so nothing of the site's stays behind in one.
    const now = rows(), free = H.mine().map((_, i) => i).filter((i) => !now.some((r) => r.n === i));
    for (const r of now.filter((x) => x.is === "odd")) {
      if (!free.length) break;
      const n = free.shift();
      for (const c of r.cells) {
        const ans = M.answer({ key: c.key }, profile, { n, section: part, label: c.f.label });
        if (!ans.why && (await fillOne(c.f, ans, c.key).catch(() => false)) === true) { ours.add(c.f.el); continue; }
        if (c.f.kind === "text") type(c.f.el, "");
        else if (c.f.kind === "rich") write(c.f, "");
        else if (c.f.kind === "select") { c.f.el.selectedIndex = [...c.f.el.options].findIndex((o) => !o.value || noSelection(o.text)); fire(c.f.el, "input", "change"); }
      }
    }
    await run("again");
    const left = odd.filter((r) => r.part === part).length;
    draw(!left ? `Your ${H.word} is in. Check it before you submit.` : stuck ? `I couldn't find this site's Delete button. Delete ${left > 1 ? `the ${left} entries` : "the entry"} on the page yourself, then press Fill again.` : `${left} still to remove on the page.`);
  }

  async function finish(usable, mine, attached, gave) {
    const count = {}, entries = {}, at = [scrollX, scrollY], placed = new Map();
    for (const el of mine) ours.add(el);
    const history = historyRows(usable);
    odd = history.filter((r) => r.is === "odd");
    for (const r of history) for (const c of r.cells) placed.set(c.f.el, { ...r, key: c.key });
    let section = null;
    const about = auto || (usable.some((f) => ["auth", "sponsor", "authNoSponsor"].includes(M.classify(f.label)?.key)) && (await jobHere())) || {};
    for (const f of usable) {
      const { el } = f;
      if (!el.isConnected) continue;
      const row = placed.get(el); if (row) placedIn.add(el);
      const hit = row ? (row.key === "none" ? null : { key: row.key }) : M.classify(f.label, { name: el.name, id: el.id, type: el.type, autocomplete: el.autocomplete });
      f.key = hit?.key;
      if (f.key === "resumeLanguage" && (!f.required || document.querySelector("[data-automation-id]") || usable.filter((x) => /^\W*language\W*$/i.test(x.label)).length > 1)) f.key = hit.key = "none"; // a list of the languages you speak, not the resume's own
      const around = !row && WHAT.includes(f.key) ? sectionOf(el) : {}, part = row?.part || partOf(el) || around.part;
      if (part) section = part;
      if (part === "edu" && f.key === "country") f.key = hit.key = "schoolCountry"; // where the school is, not where you live
      const elsewhere = around.aside ? `This part is about ${around.aside.replace(/\s*[*✱]\s*/g, "").toLowerCase()}, so I left it` : part && PLACE.includes(f.key) && !(part === "job" && ["location", "city"].includes(f.key)) ? `This asks where the ${part === "edu" ? "school" : "job"} was` : "";
      if (part === "job" && ["location", "city"].includes(f.key)) f.key = hit.key = "jobLocation"; // where that job was, not where you live
      if (["school", "degree", "field"].includes(f.key)) section = "edu";
      if (["jobTitle", "company"].includes(f.key)) section = "job";
      const slot = /^(start|end)/.test(f.key || "") ? `${section}-${f.key}` : f.key;
      let n = hit ? (count[slot] = (count[slot] ?? -1) + 1) : 0;
      // Each numbered entry on the page is one job or school, whichever of its boxes are showing.
      const entry = part && entryOf(el);
      if (entry) { const seen = (entries[part] ??= []); if (!seen.includes(entry)) seen.push(entry); n = seen.indexOf(entry); }
      if (row?.n !== undefined) n = row.n;
      if (["prompt", "date"].includes(f.kind) ? !visible(fieldBox(el)) : ["text", "select", "combo"].includes(f.kind) && !visible(el)) { f.state = "gone"; continue; } // an earlier answer hid this one
      f.was = current(f);
      if (row && ["odd", "yours"].includes(row.is)) { f.state = ours.has(el) ? "filled" : "had"; continue; } // never half yours and half the site's
      // "If yes, explain": when the answer before it is no, it doesn't apply. Only a box that must be filled gets "N/A".
      const prev = usable[usable.indexOf(f) - 1], follow = f.kind === "text" && prev ? M.followUp(f.label, { key: prev.key, value: current(prev), yesno: (prev.opts || []).length === 2 ? prev.opts.every((o) => /^(yes|no|oui|non)\b/i.test(o.trim())) : /^(yes|no|oui|non)$/i.test(current(prev)) }) : "";
      if (follow === "yes" && f.was === "N/A" && ours.has(el) && !edited.has(el)) { type(el, ""); f.was = ""; } // the answer before it changed
      const more = f.key === "skills" && f.kind === "prompt" && f.was; // some skills are in: add the ones that aren't
      if (edited.has(el) || (f.was && !more)) { f.state = mine.has(el) ? "filled" : "had"; continue; }
      if (f.key === "secret") { f.state = "needs"; f.why = el.type === "password" ? "Choose one yourself, or save a job-site password on My details" : "Private, so always left for you"; continue; }
      if (mayAgree(f)) { f.key = "promise"; const r = await agreeTo(f); f.state = r === true ? "filled" : "needs"; f.why = r === true ? "" : r; continue; }
      if (f.key === "promise" || (f.kind === "tick" && !["currentJob", "relocate"].includes(f.key))) { f.state = f.required || f.key === "promise" ? "needs" : "optional"; f.why = "Yours to read and agree to"; continue; }
      if (["currentJob", "relocate"].includes(hit?.key) && f.kind === "tick" && M.answer(hit, profile, { n }).yesno === false) { f.state = "had"; continue; } // rightly left unticked
      if (f.key === "skills" && f.kind === "text" && skillTags(el).length) { f.state = "had"; continue; } // it takes one skill at a time, and has some
      if (elsewhere) { f.state = f.required ? "needs" : "optional"; f.why = elsewhere; continue; }
      if (follow && !f.was) {
        if (follow === "no" && f.required && (await fillOne(f, { value: "N/A" }, null)) === true) { ours.add(el); f.state = "filled"; f.note = `"N/A", because you answered "${current(prev).slice(0, 40)}" just above`; continue; }
        f.state = f.required ? "needs" : "optional"; f.why = follow === "no" ? "Doesn't apply to your answer above" : follow === "open" ? "Answer the question above it first" : "Your answer above needs a few words here"; continue;
      }
      const past = M.findSaved(f.label, saved);
      const ans = past ? { value: past.a } : hit ? M.answer(hit, profile, { n, section, label: f.label, source: about.source, country: about.country, places: about.places, heading: f.key === "prefLocations" ? heading() : "", title: `${document.title} ${location.hostname} ${location.pathname}` }) : { why: "No saved answer for this question" };
      if (more && !ans.list) { f.state = "had"; continue; }
      if (ans.why) { f.state = f.required ? "needs" : "optional"; f.why = ans.why; continue; }
      let r;
      try { r = await fillOne(f, ans, past ? null : f.key); if (r === true) ours.add(el); } catch (e) { r = "Couldn't fill this one"; console.warn("Job Form Filler:", f.label, e); }
      if (r === true && ans.note) f.note = ans.note;
      if (r === true && f.key === "degree" && /highest/i.test(f.label) && M.answer({ key: "eduNote" }, profile, {}).value) f.note = "You haven't finished this one yet. Please check it's what they mean";
      if (r === true && ["minEducation", "minLanguage", "understandHours"].includes(f.key)) f.note = "Your saved answer. Check it against this posting";
      if (r === true || more) f.state = "filled"; else { f.state = f.required ? "needs" : "optional"; f.why = r; f.tried = !/^(No option clearly|Left for you|Needs an? |Your answer is longer)/.test(r); }
    }
    if (!edited.has(document.activeElement)) document.activeElement?.blur?.();
    if (gave) await resumeRead(gave);
    await quiet(150, 400);
    // The site's own reading of the resume may have replaced an answer: put yours back.
    for (const f of usable) if (gave && !edited.has(f.el) && f.state === "filled" && f.want && f.el.isConnected && current(f) && !alike(f.el.value, f.want)) { type(f.el, f.want); await breath(); if (!alike(f.el.value, f.want)) f.note = "The site changed this from your answer, so please check it"; }
    // Some forms wipe an answer a moment later, so look again before calling it filled.
    for (const f of usable) if (f.state === "filled" && f.el.isConnected && !current(f)) { f.lost = true; f.state = f.required ? "needs" : "optional"; f.why = "The form cleared this, so please enter it yourself"; }
    scrollTo(...at);
    mark();
    draw(attached);
    return summary();
  }

  // An empty box can keep its own words ("Upload a CV") hidden where a file's name goes, so only a name that shows counts.
  const slotFile = (f) => { const a = f.slot && f.el.querySelector("[id$=_attachDownloadLabelLink]"); return a && visible(a) ? a.textContent.trim() : ""; }, holds = (f) => !!(f.el.files?.length || slotFile(f));
  const ownNames = () => [auto?.resume?.name, auto?.papers?.name].filter(Boolean);
  // A drawn box can show the resume from your last application there, so only this job's own file counts.
  const holdsFile = () => scan().some((f) => isResumeField(f) && !f.slot && f.el.files?.length) || ownNames().some((n) => onPage(n));
  // A resume of yours for another job that the site kept from an earlier application, listed next to this one. It's named, never removed.
  const leftover = () => {
    const mine = [...ownNames(), auto?.papers?.letter?.name, ...(inside?.files || []).map((f) => f.name)], you = `${auto?.resume?.name.split("_")[0]}_`;
    return !auto?.resume ? "" : [...document.querySelectorAll("[data-automation-id=file-upload-item]")].map((e) => e.textContent.match(/[\w().-]+\.(pdf|docx?)/i)?.[0]).find((n) => n?.startsWith(you) && !mine.includes(n)) || "";
  };
  // "Resume, Cover Letter and Transcript" in one box: the resume goes in, and you're told about the rest.
  const extras = () => { if (ownNames()[1] && document.body.innerText.includes(ownNames()[1])) return ""; const f = fields.find(isResumeField); const m = f && [...new Set((f.label.toLowerCase().match(/cover letter|lettre de motivation|transcript/g) || []))]; const n = f ? Math.max(f.el.files?.length || 0, document.querySelectorAll("[data-automation-id=file-upload-item]").length) : 0; return m?.length && n < 2 ? m.join(" and ") : ""; };
  const pageName = () => { const step = document.querySelector("[data-automation-id=progressBarActiveStep]"); const t = step ? text(step).replace(/^current step \d+ of \d+/i, "").trim() : [...document.querySelectorAll("h2,h1")].filter(visible).map(text).find(Boolean); return (t || document.title).slice(0, 60); };
  // A required file box counts as "needs you" until it holds something.
  const plain = (f) => (f.label || "Unlabelled field").replace(/\s*[*✱]\s*/g, " ").trim().slice(0, 90);
  function summary() {
    const waiting = fields.filter((f) => f.state === "needs" && f.el.isConnected && !(["secret", "promise"].includes(f.key) ? f.kind === "tick" && f.el.checked : current(f)));
    const files = fields.filter((f) => f.kind === "file" && f.required && f.el.isConnected && !holds(f) && !(isResumeField(f) && holdsFile()));
    return { fields: fields.length, filled: fields.filter((f) => f.state === "filled").length, needs: [...oddParts().map(oddLine), ...[...waiting, ...files].map(plain)],
      attachedDoc: inside?.x?.doc && inside.files.some((f) => f.parts.includes("resume") && onPage(f.name)) ? inside.x.doc : null,
      resumeBox: fields.some(isResumeField), resumeOn: !!holdsFile(), extras: extras(), leftover: leftover(), short, agreed: agreed().map(plain), terms: toAccept().length, page: pageName(), covered: document.hidden,
      // For the record of each form: the questions and why they were left, never an answer.
      left: [...fields.filter((f) => ["needs", "optional"].includes(f.state) && f.label && f.el.isConnected && !current(f)), ...files].map((f) => ({ q: plain(f), why: f.why || (f.kind === "file" ? "A file only you can add" : ""), must: f.state === "needs" || f.kind === "file" })).concat(fields.filter((f) => f.note).map((f) => ({ q: plain(f), why: f.note }))).slice(0, 40) };
  }

  function mark() {
    for (const f of fields) {
      const box = f.kind === "combo" ? comboBox(f.el) : f.kind === "prompt" || f.kind === "date" ? fieldBox(f.el) : ["radio", "checkbox", "buttons"].includes(f.kind) ? f.el.closest("fieldset,[role=radiogroup],[role=group],ul") || f.el.parentElement : f.el;
      if (box) box.style.boxShadow = f.state === "filled" ? "0 0 0 2px #2f8f5b" : f.state === "needs" ? "0 0 0 2px #c77700" : "";
    }
  }

  // ---------- resume ----------
  // A box asking for a resume first and other papers after it still takes the resume.
  const isResumeField = (f) => { if (f.kind !== "file" || /autofill|parse/i.test(f.label)) return false; const cv = f.label.search(/resume|resumé|résumé|\bc\.?v\b|curriculum/i), other = f.label.search(/cover|lettre|transcript/i); return cv >= 0 && (other < 0 || cv < other); };
  // Everything Resume Studio has built, next to the files kept in this browser. This page's company comes first.
  async function listBuilt() {
    const r = await Promise.race([chrome.runtime.sendMessage({ type: "resumes" }).catch((e) => ({ error: e.message })), wait(8000).then(() => ({ error: "Job Radar took too long to answer." }))]);
    listError = r?.error || "";
    built = r?.value || [];
    sortResumes();
    listed = true;
  }
  // On a page you opened yourself: the skills on the resume built for exactly this job, if there is one. Another job at the same company doesn't count.
  async function skillsHere() {
    await listBuilt().catch(() => {});
    const x = resumes.find((r) => r.doc && r.fit >= 1.99);
    if (!x) return null;
    const r = await Promise.race([ask({ type: "papers", id: x.doc }), wait(6000)]);
    if (r?.value) Object.assign(x, { papers: r.value, looked: true });
    return r?.value?.skills;
  }
  // Where this job is, on a page you opened yourself: only when Job Radar built a resume for exactly this job and knows its country.
  async function jobHere() {
    if (!listed) await listBuilt().catch(() => {});
    const jobs = M.forThisJob(resumes).map((r) => r.about).filter((x) => x?.country);
    return new Set(jobs.map((x) => x.country)).size === 1 ? jobs[0] : null;
  }
  function sortResumes() {
    const kept = resumes.filter((x) => !built.some((y) => (x.doc && y.id === x.doc) || (x.job && String(y.job) === String(x.job)))), all = [...kept, ...built.map((y) => ({ name: y.name, type: "application/pdf", doc: y.id, company: y.company, title: y.title, at: y.at, ref: y.ref, job: y.job_id, about: y.about, label: [y.company, y.title].filter(Boolean).join(", ") }))];
    const page = `${document.title} ${location.hostname} ${location.pathname} ${[...document.querySelectorAll("h1,h2")].slice(0, 4).map((e) => e.textContent).join(" ")}`;
    const whole = (document.body.innerText || "").slice(0, 60000);
    const here = (x) => !!hereJob && x.job === hereJob.id; // built for the job your apply list opened in this tab
    const own = (x) => !!x.doc && x.doc === auto?.resume?.doc; // the one this run is using is for this job, whatever the page says
    if (auto?.papers) for (const x of all.filter(own)) Object.assign(x, { papers: auto.papers, looked: true });
    resumes = all.map((x, i) => [own(x) || here(x) ? 3 : M.fitsPage(x, page, whole), i, Object.assign(x, { here: false })]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([fit, , x]) => Object.assign(x, { here: fit > 0, fit }));
  }
  // Brings the file over from Job Radar when it isn't in this browser yet. Returns what went wrong, or nothing.
  async function fetchFile(x) {
    if (!x.data) { // a file made just now already has its content
      const r = await ask({ type: "resume", id: x.doc, name: x.name });
      if (!r?.value) return `I couldn't get that resume. ${r?.error || ""}`;
      x.data = r.value;
    }
    return "";
  }
  const bytesOf = (x) => Uint8Array.from(atob(x.data), (c) => c.charCodeAt(0));
  // Some sites draw the whole form again after an upload. Follow each question to its new box, and fill again only if answers were lost.
  async function afterUpload(said) {
    if (auto || !fields.some((f) => f.state === "filled" && !f.el.isConnected)) return said; // an apply run fills after it uploads
    await quiet(150, 800);
    const now = scan(), used = new Set();
    for (const f of fields) {
      const n = now.find((x) => !used.has(x) && x.kind === f.kind && x.label === f.label);
      if (n) { used.add(n); Object.assign(f, { el: n.el, els: n.els, opts: n.opts ?? f.opts, slot: n.slot }); }
    }
    if (!fields.some((f) => f.state === "filled" && (!f.el.isConnected || !current(f)))) { mark(); return said; }
    await run("again");
    return `${said} The site cleared the form after the upload, so I filled it again.`;
  }
  const attachPicked = async (x) => afterUpload(await attach(x));
  // For a site whose upload box I can't reach: a copy on your computer, to add yourself.
  async function download(x) {
    const wrong = await fetchFile(x);
    if (wrong) return wrong;
    const url = URL.createObjectURL(new Blob([bytesOf(x)], { type: x.type || "application/pdf" }));
    h("a", { href: url, download: x.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return `Saved ${x.name} to your downloads.`;
  }
  const LETTER = /cover(ing)? letter|lettre de (motivation|pr[ée]sentation)/i, TRANSCRIPT = /transcript|relev[ée]s? de notes/i;
  const boxFor = (what) => scan().find((f) => f.kind === "file" && f.el.isConnected && (what === "resume" ? isResumeField(f) : !isResumeField(f) && (what === "letter" ? LETTER : TRANSCRIPT).test(f.label)));
  const attach = async (x) => { const said = (await fetchFile(x)) || await put("resume", x); if (/^Attached/.test(said)) inside = { x, files: [{ name: x.name, parts: ["resume"] }] }; return said; };
  // Puts a file in the box for a resume, letter or transcript. A box that already holds something is never emptied: that would delete your file on the site.
  async function put(what, file) {
    const f = boxFor(what), name = what === "letter" ? "cover letter" : what;
    if (!f) return `I couldn't find the ${name} box. Press Download, then add the file yourself.`;
    const dt = new DataTransfer(), ok = `Attached ${file.name}. Check that the page shows it.`, no = "The page didn't take the file. Please add it yourself.";
    dt.items.add(new File([bytesOf(file)], file.name, { type: file.type || "application/pdf" }));
    const give = (el) => { el.files = dt.files; const n = el.files.length; fire(el, "input", "change"); return n; };
    if (!f.slot) {
      if (f.el.files?.length) return "A file is already selected. Review or remove it first.";
      give(f.el);
      await sleep(450);
      const selected = boxFor(what)?.el.files;
      return selected?.length === 1 && selected[0].name === file.name && selected[0].size === dt.files[0].size ? ok : no;
    }
    const old = slotFile(f);
    if (old === file.name) return "A file with that name is already here. Check its contents first.";
    if (old) return `The ${name} box already holds ${old}. Remove it on the page, then press Attach.`;
    const input = await openSlot(f);
    if (!input) return `I couldn't open the ${name} box. Press Download, then add the file yourself.`;
    const before = refusal(boxFor(what)), pop = input.closest(POPUP), done = () => { const now = boxFor(what); return !!now && slotFile(now) === file.name; };
    const why = () => { const now = refusal(boxFor(what)); return now === before ? "" : now; };
    if (input.files?.length) return "Review the file already in this box first.";
    give(input);
    await until(() => done() || why(), 1500);
    // Some pop-ups wait for their own Upload button. Only that one, in that pop-up, is ever pressed.
    if (!done() && !why() && pop && visible(pop)) [...pop.querySelectorAll("button,[role=button]")].find((b) => visible(b) && !b.disabled && /^upload$/i.test(b.textContent.trim()))?.click();
    await until(() => done() || why(), 30000);
    return done() ? ok : why() ? `The site didn't accept ${file.name}. It says: ${why()}` : no;
  }
  const POPUP = ".sfoverlaycontainer,[role=dialog],[role=alertdialog],[role=menu]";
  const refusal = (f) => (f ? [...new Set([...f.el.querySelectorAll("[id$=_validationMsg],.rcmValidationMsgArea,[role=alert]")].filter(visible).map((e) => e.textContent.replace(/\s+/g, " ").trim()))].filter(Boolean).join(" ").slice(0, 200) : "");
  // Presses the plus of a drawn upload box and returns the file box behind it. The computer's own file window is kept shut: the file is already here.
  async function openSlot(f) {
    const icon = f.el.querySelector("[id$=_attachIcon],.addAttachments") || f.el.querySelector("button,[role=button]");
    if (!icon || icon.matches(".removeAttachments")) return null; // a bin: pressing it would delete a file
    const inputs = () => [...document.querySelectorAll("input[type=file]")], shows = (x) => { const p = x.closest(POPUP); return !!p && visible(p); };
    const mouse = (el, ...types) => types.forEach((t) => el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })));
    if (inputs().some(shows)) { mouse(document.body, "mousedown", "mouseup"); await until(() => !inputs().some(shows), 600); } // a pop-up left open may belong to another box
    const had = new Set(inputs()), open = new Set([...document.querySelectorAll(POPUP)].filter(visible));
    let asked = null;
    const hold = (e) => { const x = e.composedPath()[0]; if (x?.matches?.("input[type=file]")) { asked = x; e.preventDefault(); } };
    window.addEventListener("click", hold, true);
    try {
      const found = () => asked || inputs().find((x) => !had.has(x)) || inputs().find((x) => had.has(x) && shows(x) && !open.has(x.closest(POPUP)));
      const choice = () => [...document.querySelectorAll(POPUP)].filter((p) => visible(p) && !open.has(p)).flatMap((p) => [...p.querySelectorAll("button,a,li,[role=button],[role=menuitem]")]).find((b) => visible(b) && /^(upload|choose|select|browse)( a file)?( from)?( my| your| this)?( (device|computer))$/i.test(b.textContent.replace(/\s+/g, " ").trim()));
      icon.click();
      await until(() => found() || choice(), 8000);
      if (!found() && choice()) { choice().click(); await until(found, 4000); }
      return found() || null;
    } finally { window.removeEventListener("click", hold, true); }
  }

  const onPage = (name) => scan().some((f) => f.kind === "file" && (f.slot ? slotFile(f) === name : [...(f.el.files || [])].some((y) => y.name === name))) ||
    [...document.querySelectorAll("[data-automation-id=file-upload-item]")].some((e) => e.innerText.includes(name)) || (readsFile() && document.body.innerText.includes(name)); // it empties its box, and says which file it read
  // Several files in one box, as if you had picked them together. Returns the names the page didn't take.
  async function putSeveral(files) {
    const give = (list) => { const f = boxFor("resume"); if (!f) return; const dt = new DataTransfer(); for (const x of list) dt.items.add(new File([bytesOf(x)], x.name, { type: x.type || "application/pdf" })); f.el.files = dt.files; fire(f.el, "input", "change"); };
    const left = () => files.filter((x) => !onPage(x.name));
    if (boxFor("resume")?.el.files?.length) return files.map((x) => x.name);
    give(files);
    await sleep(450);
    await until(() => !left().length, 15000);

    return left().map((x) => x.name);
  }

  // ---------- the cover letter and transcript a posting asks for ----------
  let short = ""; // what an apply run couldn't add, for you to do
  const needsPapers = (p) => !!(p?.asks && (p.asks.letter || p.asks.transcript));
  const paperNames = (p) => [p.asks.letter && "cover letter", p.asks.transcript && "transcript"].filter(Boolean).join(" and ");
  const paperName = (k) => (k === "letter" ? "cover letter" : k);
  // A page left open while the extension was reloaded keeps the old panel, which can't reach the extension any more.
  const ask = async (m) => { try { return await chrome.runtime.sendMessage(m); } catch (e) { return !chrome.runtime?.id || /context invalidated/i.test(e.message) ? { error: "The extension was updated. Reload this page, then try again." } : { error: e.message, cut: true }; } };
  // Uses the letter Job Radar already has, or has it write one. If the browser stops waiting, the letter is still being written, so look again.
  async function getLetter(x) {
    if (x.papers.letter) return "";
    const r = await ask({ type: "letter", id: x.doc });
    if (r?.value) { x.papers.letter = r.value; return ""; }
    for (let i = 0; r?.cut && i < 12; i++) { await sleep(5000); const p = await ask({ type: "papers", id: x.doc }); if (p?.value?.letter) { x.papers = p.value; return ""; } }
    return r?.error || "The cover letter took too long.";
  }
  async function getPaper(x, parts, name) {
    const r = await ask({ type: "paper", id: x.doc, parts: parts.join(",") });
    if (!r?.value) throw new Error(`I couldn't get your ${parts.map((p) => (p === "letter" ? "cover letter" : p)).join(", ")}. ${r?.error || ""}`);
    return { name, type: "application/pdf", data: r.value };
  }
  // Why your transcript can't be used, or nothing. What the panel was told may be old, so a "no" is always asked again.
  async function noTranscript(x) {
    if (x.papers.transcript === "ready") return "";
    const now = await ask({ type: "papers", id: x.doc });
    if (!now?.value) return `I couldn't check your transcript with Job Radar. ${now?.error || ""}`;
    x.papers = now.value;
    return { ready: "", off: "Your transcript is switched off for me. Turn it on in Job Radar, under Settings, Extension, then try again." }[x.papers.transcript] ?? "Add your transcript as a PDF on Job Radar's Documents page, then try again.";
  }
  // What is missing before the papers can be put together, or nothing.
  async function ready(x) {
    const wrong = x.papers.asks.transcript ? await noTranscript(x) : "";
    return wrong || (x.papers.asks.letter ? getLetter(x) : "");
  }
  // One PDF when the posting wants one. Otherwise each paper goes in its own box, and any without a box joins the resume.
  function split(p) {
    const asked = ["letter", "transcript"].filter((k) => p.asks[k]), own = p.asks.one ? [] : asked.filter((k) => boxFor(k));
    const alone = !p.asks.one && !boxFor("resume")?.el.multiple && readsFile() ? asked.filter((k) => !own.includes(k)) : []; // it would read them as jobs
    return { own, alone, joined: ["letter", "resume", "transcript"].filter((k) => k === "resume" || (asked.includes(k) && !own.includes(k) && !alone.includes(k))) };
  }
  async function attachAll(x) {
    const stop = (why) => { short = why; return why; };
    if (!boxFor("resume")) return stop("I couldn't find the resume box. Press Download, then add the file yourself.");
    const wrong = await ready(x);
    if (wrong) { stop(wrong); return auto ? `${wrong} ${await attach(x)}` : wrong; } // an apply run still adds the resume, and stops for you
    try {
      const { own, joined, alone } = split(x.papers), apart = joined.length > 1 && !x.papers.asks.one && boxFor("resume").el.multiple; // a box that takes several files gets each paper on its own
      const nameOf = (parts) => (parts.length > 1 ? x.papers.name : parts[0] === "resume" ? x.name : parts[0] === "letter" ? x.papers.letter.name : "Transcript.pdf");
      const here = inside && inside.x.doc === x.doc ? inside.files.filter((f) => onPage(f.name)) : [], has = (k) => here.some((f) => f.parts.includes(k)); // never the same paper twice
      const plan = [...(apart ? ["resume", ...joined.filter((k) => k !== "resume")].map((k) => [k]) : [joined]).map((parts) => ["resume", parts]), ...own.map((k) => [k, [k]])].filter(([, parts]) => !parts.every(has));
      if (!plan.length) return `Everything is already attached: ${here.map((f) => `${f.name} (${f.parts.map(paperName).join(", ")})`).join("; ")}. To send it again, remove it on the page first.`;
      const said = [], went = [], files = [];
      for (const [box, parts] of plan) {
        const file = parts.length === 1 && parts[0] === "resume" ? ((await fetchFile(x)) ? null : x) : await getPaper(x, parts, nameOf(parts));
        if (!file) return stop("I couldn't get that resume.");
        files.push({ box, parts, file });
      }
      const several = apart ? files.filter((f) => f.box === "resume") : [];
      if (several.length) {
        const missing = await putSeveral(several.map((f) => f.file)), ok = several.filter((f) => !missing.includes(f.file.name));
        went.push(...ok);
        if (ok.length) said.push(`Attached ${ok.map((f) => f.file.name).join(", ")}. Check that the page shows ${ok.length > 1 ? "each one" : "it"}.`);
        if (missing.length) { said.push(`The page didn't take ${missing.join(", ")}. Please add ${missing.length > 1 ? "those" : "that"} yourself.`); stop(said.at(-1)); }
      }
      for (const f of files.filter((y) => !several.includes(y))) { const r = await put(f.box, f.file); said.push(r); if (/^Attached/.test(r)) went.push(f); else stop(r); }
      if (went.length) inside = { x, files: [...here, ...went.map((f) => ({ name: f.file.name, parts: f.parts }))] };
      const one = went.find((f) => f.parts.length > 1);
      if (one) said.push(`That one PDF holds your ${one.parts.map(paperName).join(", ")}.`);
      if (alone.length) said.push(stop(`This site turns the uploaded file into your work history, so I put in only your resume. The posting also asks for your ${alone.map(paperName).join(" and ")}: download ${alone.length > 1 ? "them" : "it"} from my panel and look for a place for other documents.`));
      if (x.papers.asks.letter) said.push("Read the cover letter before you submit.");
      return afterUpload(said.join(" "));
    } catch (e) { return stop(e.message); }
  }
  // One paper the posting didn't ask for, because you pressed its button. It goes beside the resume and never replaces it.
  async function extra(x, kind) {
    const wrong = await (kind === "letter" ? getLetter : noTranscript)(x);
    if (wrong) return wrong;
    const file = await getPaper(x, [kind], kind === "letter" ? x.papers.letter.name : "Transcript.pdf"), own = boxFor(kind), to = own || boxFor("resume");
    if (!to || (!own && (to.slot || !to.el.multiple))) return `${await download(file)} This page has no box for a ${paperName(kind)}, and its resume box takes one file.`;
    if (onPage(file.name)) return `${file.name} is already on the page.`;
    if (own) { const said = await put(kind, file); if (!/^Attached/.test(said)) return said; }
    else if ((await putSeveral([file])).length) return `The page didn't take ${file.name}. Please add it yourself.`;
    const here = inside?.x.doc === x.doc ? inside.files.filter((f) => onPage(f.name)) : [];
    inside = { x, files: [...here, { name: file.name, parts: [kind] }] };
    return `Attached ${file.name}. Check that the page shows it.${kind === "letter" ? " Read the letter before you submit." : ""}`;
  }
  async function downloadAll(x) {
    const wrong = await ready(x);
    if (wrong) return wrong;
    return download(await getPaper(x, ["letter", "resume", "transcript"].filter((k) => k === "resume" || x.papers.asks[k]), x.papers.name));
  }
  const downloadLetter = async (x) => (await getLetter(x)) || download(await getPaper(x, ["letter"], x.papers.letter.name));

  // What went into the form, file by file. Several papers can be one PDF, and the site shows only its name.
  let holder = null;
  const attachedBox = () => { holder = h("div", {}); showAttached(); return holder; };
  const showAttached = () => holder?.replaceChildren(...attachedList());
  function attachedList() {
    const x = inside?.x || (auto?.papers?.letter && auto.papers.asks.letter ? { ...auto.resume, papers: auto.papers } : null);
    if (!x) return [];
    const note = h("p", {}), read = h("button", { className: "b", textContent: "Read the letter", onclick: async () => { read.disabled = true; note.textContent = "Getting the letter…"; note.textContent = await downloadLetter(x).catch((e) => e.message); read.disabled = false; } });
    note.setAttribute("role", "status");
    const builtFor = x.label ? `, made for ${x.label}` : "";
    const letter = (x.papers?.asks.letter || inside?.files.some((f) => f.parts.includes("letter"))) && x.papers?.letter;
    return [h("h3", { textContent: inside ? "Attached for this job" : "Cover letter" }),
      ...(inside ? [h("ul", {}, ...inside.files.map((f) => h("li", {}, h("div", { className: "it" }, f.name, h("small", { textContent: f.parts.length > 1 ? `One PDF with your ${f.parts.map(paperName).join(", then ")}${builtFor}` : `Your ${paperName(f.parts[0])}${f.parts[0] === "transcript" ? "" : builtFor}` })))))] : [h("p", { textContent: holdsFile() ? "Written for this job. Check that it's in the file on the page." : "Written for this job. It goes in when the form asks for your resume." })]),
      ...(letter ? [h("p", { textContent: "AI wrote the cover letter. Read it before you submit." }), h("div", { className: "row tight" }, read), note] : [])];
  }

  // ---------- the review page ----------
  const REVIEW = /^review( and submit| & submit|( (my|your|the))? (application|information|details|answers))?\W*$/i;
  function isReview() {
    const step = document.querySelector("[data-automation-id=progressBarActiveStep]");
    if (step) return REVIEW.test(text(step).replace(/^current step \d+ of \d+/i, "").trim());
    return [...document.querySelectorAll("h1,h2,h3")].some((x) => visible(x) && REVIEW.test(text(x)));
  }
  // Reads the page back and compares it with your details. It changes nothing. What it can't match is listed as "not found", not as wrong.
  function checkReview() {
    const main = [...document.querySelectorAll("[data-automation-id=applyFlowPage],main,[role=main]")].find((x) => (x.innerText || "").length > 150) || document.body;
    const lines = main.innerText.split(/[\n\t]+/).map((x) => x.replace(/[\s\u00a0]+/g, " ").trim()).filter((x) => x && !/^\*$/.test(x)), all = M.norm(lines.join(" \n ")), digits = all.replace(/\D/g, "");
    const ok = [], wrong = [], missing = [], b = profile.basics || {}, short = (s) => s.replace(/\s*[*✱]\s*/g, " ").trim().slice(0, 110);
    const has = (v) => !!v && all.includes(M.norm(v)), look = (name, v, found = has(v)) => { if (v) (found ? ok : missing).push(name); };
    const asks = (x) => /[?*✱]\s*$/.test(x), none = /^(\(?(blank|none|empty)\)?|no (response|answer)( provided)?|not (provided|answered)|-+|—)$/i;
    for (let i = 0; i < lines.length; i++) {
      const pair = lines[i].match(/^([^:?]{3,40}):\s+(.+)$/), q = pair ? pair[1] : lines[i], v = pair ? pair[2] : lines[i + 1] || "";
      const hit = M.classify(q, {});
      if (asks(q) && (none.test(v) || (asks(v) && !pair))) { wrong.push({ q: short(q), why: "No answer is shown" }); continue; }
      if (!hit) continue;
      if (["firstName", "lastName", "email"].includes(hit.key) && b[hit.key] && q.length < 40 && v && !asks(v) && M.norm(v) !== M.norm(b[hit.key]) && !(hit.key === "email" && !v.includes("@"))) { wrong.push({ q: short(q), why: `The page says "${v.slice(0, 60)}". My details says "${b[hit.key]}"` }); continue; }
      const said = v.match(/^(yes|no|oui|non)\b/i)?.[0];
      if (!said) continue;
      const past = M.findSaved(q, saved), ans = past ? { yesno: /^(yes|oui)\b/i.test(past.a) ? true : /^(no|non)\b/i.test(past.a) ? false : undefined } : M.answer(hit, profile, { label: q, country: auto?.country, places: auto?.places, title: `${document.title} ${location.hostname} ${location.pathname}` });
      if (ans.yesno === undefined) continue;
      if (/^(yes|oui)$/i.test(said) === ans.yesno) ok.push(short(q)); else wrong.push({ q: short(q), why: `The page says ${said}. Your saved answer is ${ans.yesno ? "Yes" : "No"}` });
    }
    const seen = (label) => wrong.some((w) => M.classify(w.q, {})?.key === label);
    if (!seen("firstName") && !seen("lastName")) look("Name", [b.firstName, b.lastName].filter(Boolean).join(" "), has(b.firstName) && has(b.lastName));
    if (!seen("email")) look("Email", b.email);
    const phone = String(b.phone || "").replace(/\D/g, "").slice(-10);
    look("Phone", phone, phone.length > 6 && digits.includes(phone));
    for (const s of (profile.education || []).slice(0, 5)) look(s.school, s.school, M.wordings(s.school || "", "school").some(has));
    for (const e of (profile.experience || []).filter((x) => x.isJob).slice(0, 5)) look(e.company, e.company);
    const file = lines.join("\n").match(/[^\n/\\]{1,90}\.(pdf|docx?)\b/i)?.[0].trim();
    if (auto?.resume) { const own = ownNames().find(has); if (own) ok.push(`Resume: ${own}`); else if (file) wrong.push({ q: "Resume", why: `The page shows ${file}, not ${auto.resume.name}` }); else missing.push(`Resume ${auto.resume.name}`); }
    else if (file) {
      const of = resumes.filter((r) => r.company && has(r.name));
      if (of.length && !of.some((r) => r.here)) wrong.push({ q: "Resume", why: `${of[0].name} was built for ${of[0].company}. Is that the right one?` }); else ok.push(`Resume: ${file}`);
    } else missing.push("Resume");
    return { ok: [...new Set(ok)], wrong: wrong.filter((w, i) => wrong.findIndex((x) => x.q === w.q) === i), missing: [...new Set(missing)] };
  }

  // ---------- remembering what the person typed ----------
  const learnable = () => fields.filter((f) => (f.state === "needs" || f.state === "optional") && !["tick", "date", "rich"].includes(f.kind) && !placedIn.has(f.el) && f.key !== "secret" && f.key !== "promise" && f.el.isConnected && M.canRemember(f.label) && current(f));
  async function remember() {
    const list = learnable();
    if (list.length) await chrome.runtime.sendMessage({ type: "remember", answers: list.map((f) => ({ q: f.label.replace(/\s*[*✱]\s*/g, " ").trim(), a: current(f) })) });
    return list.length;
  }

  // ---------- the panel ----------
  const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const CSS_TEXT = `:host{all:initial}*{box-sizing:border-box;font:14px/1.4 system-ui,sans-serif}
    section{position:fixed;display:flex;flex-direction:column;background:#fff;color:#1d1d1b;border:1px solid #b9b7b0;border-radius:6px;box-shadow:0 6px 24px #0003;z-index:2147483647}
    section.framed{position:absolute}.body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 14px 14px}
    header{display:flex;align-items:start;gap:4px;padding:12px 10px 6px 14px;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}header h2{flex:1;pointer-events:none}
    .min .body,.min .edge{display:none}.min header{padding-bottom:12px}.min h2{white-space:nowrap}
    .edge{position:absolute;touch-action:none;z-index:1}.n,.s{left:10px;right:10px;height:9px;cursor:ns-resize}.e,.w{top:10px;bottom:10px;width:9px;cursor:ew-resize}.n{top:-5px}.s{bottom:-5px}.e{right:-5px}.w{left:-5px}
    .ne,.nw,.se,.sw{width:18px;height:18px}.ne,.sw{cursor:nesw-resize}.nw,.se{cursor:nwse-resize}.ne{top:-6px;right:-6px}.nw{top:-6px;left:-6px}.se{bottom:-4px;right:-4px}.sw{bottom:-4px;left:-4px}
    .se::after,.sw::after{content:"";position:absolute;bottom:7px;width:8px;height:8px;border-bottom:2px solid #8b8981}.se::after{right:7px;border-right:2px solid #8b8981}.sw::after{left:7px;border-left:2px solid #8b8981}
    h2{font-weight:650;font-size:16px;margin:0}p{margin:6px 0}
    h3{font-weight:650;margin:14px 0 4px}ul{list-style:none;margin:0;padding:0}li button{display:block;width:100%;text-align:left;background:none;border:0;border-top:1px solid #e4e2dc;padding:7px 2px;cursor:pointer;color:inherit}
    .it{border-top:1px solid #e4e2dc;padding:7px 2px;overflow-wrap:anywhere}li button:hover{background:#f5f3ee}small{display:block;color:#66645e;font-size:12px}.b{border:1px solid #8b8981;background:#fff;color:inherit;border-radius:4px;padding:6px 10px;cursor:pointer}.go{background:#1f6b45;color:#fff;border-color:#1f6b45}.x{border:0;background:none;font-size:18px;line-height:1;width:26px;height:24px;padding:0;border-radius:4px;cursor:pointer;color:inherit}.x:hover{background:#f0eee8}
    .tight{margin-top:5px}li .tight button{display:inline-block;width:auto;border:1px solid #8b8981;padding:4px 10px}input{width:100%;padding:7px 8px;margin-bottom:4px;background:#fff;color:inherit;border:1px solid #8b8981;border-radius:4px}textarea{width:100%;min-height:110px;padding:7px 8px;background:#fff;color:inherit;border:1px solid #8b8981;border-radius:4px;resize:vertical}progress{appearance:none;display:block;width:100%;height:8px;margin:8px 0;border:0;border-radius:4px;overflow:hidden;background:#e4e2dc}progress::-webkit-progress-bar{background:#e4e2dc}progress::-webkit-progress-value{background:#1f6b45}[hidden]{display:none!important}.row{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}button:disabled{opacity:.5}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #1d5fbf;outline-offset:1px}`;
  // Where the panel sits, measured from the nearer side of the window. It is remembered, and always kept on screen.
  const framed = window !== window.top, START = { side: "r", x: 16, y: 16, w: 310, h: null }, GAP = 8, SMALL = { w: 220, h: 120 }; // h null: as tall as its content
  let where = { ...START }, asked = false, small = false, box = null;
  const clamp = (v, low, high) => Math.max(low, Math.min(v, Math.max(low, high)));
  const area = () => ({ w: document.documentElement.clientWidth || innerWidth, h: framed ? Math.max(innerHeight, document.documentElement.scrollHeight) : innerHeight });
  function useLayout(l) { asked = true; Object.assign(where, l?.[framed ? "frame" : "page"]); }
  function place() {
    if (!box?.isConnected) return;
    const a = area(), s = box.style, top = clamp(where.y, GAP, a.h - SMALL.h - GAP), room = a.h - top - GAP;
    s.width = small ? "auto" : `${clamp(where.w, SMALL.w, a.w - 2 * GAP)}px`;
    s.maxWidth = `${a.w - 2 * GAP}px`;
    s.maxHeight = `${room}px`;
    s.height = small || where.h === null ? "auto" : `${clamp(where.h, SMALL.h, room)}px`;
    s.top = `${small ? clamp(where.y, GAP, a.h - box.offsetHeight - GAP) : top}px`;
    s.left = `${clamp(where.side === "l" ? where.x : a.w - box.offsetWidth - where.x, GAP, a.w - box.offsetWidth - GAP)}px`;
  }
  const setLeft = (left, w) => { const right = area().w - left - w; Object.assign(where, left < right ? { side: "l", x: left } : { side: "r", x: right }); };
  const keep = () => { place(); chrome.runtime.sendMessage({ type: "layout", value: { [framed ? "frame" : "page"]: where } }).catch(() => {}); };
  addEventListener("resize", place);
  // One drag, from press to release. `step` gets how far the pointer has moved and the panel's box at the start.
  function drag(el, step, done) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest("button")) return;
      e.preventDefault();
      const r = { l: box.offsetLeft, t: box.offsetTop, w: box.offsetWidth, h: box.offsetHeight };
      let moved = false;
      const move = (m) => { const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; step(dx, dy, r); place(); };
      const end = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); if (moved) keep(); else done?.(); };
      el.setPointerCapture(e.pointerId);
      el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    });
  }
  function edge(d) {
    const el = h("div", { className: `edge ${d}`, title: "Drag to resize" });
    drag(el, (dx, dy, r) => {
      const a = area();
      let { l, w } = r;
      if (d.includes("e")) w = clamp(r.w + dx, SMALL.w, a.w - r.l - GAP);
      if (d.includes("w")) { l = clamp(r.l + dx, GAP, r.l + r.w - SMALL.w); w = r.l + r.w - l; }
      if (d.includes("s")) where.h = clamp(r.h + dy, SMALL.h, a.h - r.t - GAP);
      if (d.includes("n")) { where.y = clamp(r.t + dy, GAP, r.t + r.h - SMALL.h); where.h = r.t + r.h - where.y; }
      if (/[ew]/.test(d)) { where.w = w; setLeft(l, w); }
    });
    return el;
  }
  function shrink(on) {
    small = on;
    box.classList.toggle("min", on);
    const b = box.querySelector(".size");
    Object.assign(b, { textContent: on ? "+" : "–", ariaLabel: on ? "Open the panel" : "Make the panel small", title: on ? "Open" : "Make small" });
    b.setAttribute("aria-expanded", String(!on));
    place();
  }
  function mount(top, ...kids) {
    panel?.remove();
    panel = document.createElement("div");
    // Sites listen for shortcut keys. What you type in the panel is not for them.
    for (const t of ["keydown", "keypress", "keyup", "input", "change", "paste"]) panel.addEventListener(t, (e) => e.stopPropagation());
    const root = panel.attachShadow({ mode: "closed" });
    box = h("section", { className: framed ? "framed" : "" }, top, h("div", { className: "body" }, ...kids), ...["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(edge));
    top.title = "Drag to move. Double-click to put it back.";
    drag(top, (dx, dy, r) => { const a = area(); where.y = clamp(r.t + dy, GAP, a.h - r.h - GAP); setLeft(clamp(r.l + dx, GAP, a.w - r.w - GAP), r.w); }, () => { if (small) shrink(false); });
    top.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) { where = { ...START }; keep(); } });
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Job Form Filler");
    root.append(h("style", { textContent: CSS_TEXT }), box);
    document.documentElement.append(panel);
    shrink(small);
    if (!asked) chrome.runtime.sendMessage({ type: "layout" }).then((r) => { useLayout(r?.value); place(); }, () => {});
  }
  const head = (title) => h("header", {}, h("h2", { textContent: title }), h("button", { className: "x size", onclick: () => shrink(!small) }), h("button", { className: "x", textContent: "×", ariaLabel: "Close", onclick: () => { panel.remove(); fields.forEach((f) => (f.state = "")); mark(); } }));
  const settings = () => h("button", { className: "b", textContent: "My details", onclick: () => chrome.runtime.sendMessage("open-profile") });

  // Find any resume you have, by company, job title or file name. Before you type, it shows the ones for this page's company.
  let othersOpen = false, live = null; // the list on screen now: a redraw replaces it while a file is still on its way
  // No resume for this job yet: paste its description (or keep the one read from this page), and watch it being made. Your apply list
  // does the work, and only for the job it opened in this tab.
  let hereJob = null, maker = null, asksHere = false;
  function makeBox() {
    if (maker) return maker;
    const text = h("textarea", { ariaLabel: "Job description", placeholder: "Paste the job description here" }), bar = h("progress", { max: 100, value: 0, ariaLabel: "Progress of your resume" }), said = h("p"), from = h("small"), name = h("p");
    said.setAttribute("role", "status");
    const go = h("button", { className: "b go", textContent: "Build resume", onclick: async () => {
      if (text.value.trim().length < 300) { said.textContent = "That's too short to build a resume from. Paste the whole description."; return; }
      go.disabled = true; said.textContent = "Starting…";
      const r = await ask({ type: "build", jd: text.value });
      if (!r?.id) { go.disabled = false; said.textContent = r?.error || "Keep the apply list open, then try again."; return; }
      maker.show(r); watchJob();
    } });
    let read = "";
    try { const p = globalThis.__jrPage?.look(); if (p && !p.form && p.jd?.length >= 600) read = p.jd; } catch { /* you can paste it */ }
    text.value = read; from.textContent = read ? "I copied this from the page. Check that it's the job's description." : "I couldn't read a description on this page. Copy it from the posting and paste it above.";
    const el = h("div", { hidden: true }, h("h3", { textContent: "No resume for this job yet" }), name, text, from, h("div", { className: "row tight" }, go), bar, said);
    return (maker = { el, show(j) {
      el.hidden = !j?.id || (j.built && !maker.used);
      if (el.hidden) return;
      name.textContent = `${j.title}, ${j.company}`;
      if (j.busy) maker.used = true;
      el.firstChild.textContent = j.built ? "Your resume is ready" : j.busy ? "Making your resume" : "No resume for this job yet";
      for (const x of [text, from, go.parentNode]) x.hidden = !!(j.busy || j.built);
      go.disabled = !!j.busy; bar.hidden = !(j.busy || j.built); bar.value = j.built ? 100 : j.pct;
      said.textContent = j.built ? "It's in the list below." : j.busy || maker.used ? j.note : "";
    } });
  }
  async function watchJob() {
    if (asksHere) return;
    asksHere = true;
    try {
      for (let was = hereJob?.built; ;) {
        const r = await ask({ type: "jobhere" });
        if (!r?.id) { if (maker?.used) { maker.show({ ...hereJob, busy: false, note: r?.error || "I lost touch with the apply list. Open it to see how this is going." }); } return; }
        hereJob = r; makeBox().show(r);
        if (r.built && was === false) { await listBuilt().catch(() => {}); live?.show(); live?.learn(); }
        was = r.built;
        if (!r.busy || !panel?.isConnected) return;
        await wait(1500);
      }
    } finally { asksHere = false; }
  }
  function finder() {
    const box = scan().some(isResumeField), out = h("ul"), note = h("small"), said = h("p");
    const find = h("input", { type: "search", value: typed, placeholder: "Company, job title or file name", ariaLabel: "Search your resumes", autocomplete: "off" });
    said.setAttribute("role", "status"); note.setAttribute("role", "status");
    const doing = (work, x, text) => async (e) => { const b = e.currentTarget; b.disabled = true; live.about = x; b.closest("li").append(said); said.textContent = text; said.scrollIntoView({ block: "nearest" }); const end = await work(x).catch((err) => err.message); live.about = x; live.show(); showAttached(); live.said.textContent = end; b.disabled = false; live.said.scrollIntoView({ block: "nearest" }); };
    // Another job's letter is never offered here. Without a resume for this job you may pick any, so its letter comes along.
    const ours = () => M.forThisJob(resumes), withPapers = (x) => needsPapers(x.papers) && (!ours().length || ours().includes(x));
    const item = (x) => h("li", { of: x }, h("div", { className: "it" }, x.label || x.name, h("small", { textContent: [ours().includes(x) ? "Built for this job" : ours().length && x.here ? "For another job at this company" : x.here ? "Built for this company" : "", x.ref || "", x.at ? `made ${new Date(x.at).toLocaleDateString([], { month: "short", day: "numeric" })}` : "", x.label ? x.name : "Your own file"].filter(Boolean).join(" · ") }),
      ...(withPapers(x) ? papersRow(x) : []),
      h("div", { className: "row tight" }, ...(box ? [h("button", { className: "b", textContent: withPapers(x) ? "Attach resume only" : "Attach", ariaLabel: `Attach ${x.label || x.name}`, onclick: doing(attachPicked, x, "Attaching…") })] : []), h("button", { className: "b", textContent: withPapers(x) ? "Download resume" : "Download", ariaLabel: `Download ${x.label || x.name}`, onclick: doing(download, x, "Getting the file…") })), ...more(x)));
    // This job's posting leaves one or both out. You can still send them: a new letter costs a little, so it says so first.
    const more = (x) => {
      const p = x.papers, left = p && ours().includes(x) && !p.asks.one ? ["letter", "transcript"].filter((k) => !p.asks[k]) : [];
      if (!left.length) return [];
      return [h("p", { textContent: `The posting I have doesn't ask for a ${left.map(paperName).join(" or ")}. You can still add ${left.length > 1 ? "them" : "it"}.` }),
        h("div", { className: "row tight" }, ...left.map((k) => h("button", { className: "b", textContent: k === "transcript" ? "Add transcript" : p.letter ? "Add cover letter" : "Write and add cover letter (uses your AI)", onclick: doing((y) => extra(y, k), x, k === "letter" && !p.letter ? "Writing the cover letter. This takes up to a minute…" : "Getting the file…") })))];
    };
    // The posting asks for more than a resume.
    const papersRow = (x) => {
      const p = x.papers, all = p.asks.one ? "all in one PDF" : "all of them", busy = p.asks.letter && !p.letter ? "Writing the cover letter. This takes up to a minute…" : "Getting the files…";
      return [h("p", { textContent: `${ours().includes(x) ? "This job asks" : "The job it was made for asks"} for your ${paperNames(p)}${p.asks.one ? ", with the resume in one PDF" : ""}.${p.asks.transcript && p.transcript === "off" ? " Your transcript is switched off for me: turn it on in Job Radar, under Settings, Extension." : p.asks.transcript && p.transcript === "none" ? " Add your transcript as a PDF on Job Radar's Documents page first." : ""}` }),
        h("div", { className: "row tight" }, ...(box ? [h("button", { className: ours().includes(x) ? "b go" : "b", textContent: `Attach ${all}`, onclick: doing(attachAll, x, busy) })] : []), h("button", { className: "b", textContent: `Download ${all}`, onclick: doing(downloadAll, x, busy) }),
          ...(p.asks.letter ? [h("button", { className: "b", textContent: "Read the letter", onclick: doing(downloadLetter, x, busy) })] : []))];
    };
    const learn = () => { for (const x of (ours().length ? ours() : resumes.filter((y) => y.here)).filter((y) => y.doc).slice(0, 2)) if (!x.looked) { x.looked = true; ask({ type: "papers", id: x.doc }).then((r) => { if (r?.value) { x.papers = r.value; live.show(); } }); } };
    const show = () => {
      typed = find.value;
      const q = typed.trim(), here = resumes.filter((x) => x.here), hits = q ? M.searchResumes(resumes, q) : here.length ? here : resumes, most = q ? 8 : 3;
      const mine = q ? [] : ours(), rest = mine.length ? here.filter((x) => !mine.includes(x)) : [];
      out.replaceChildren(...(mine.length ? mine : hits).slice(0, most).map(item));
      if (rest.length) out.append(h("li", {}, h("details", { open: othersOpen, ontoggle: (e) => { othersOpen = e.currentTarget.open; } }, h("summary", { textContent: `Resumes for other jobs here (${rest.length})` }), h("ul", {}, ...rest.slice(0, 8).map(item)))));
      // What happened shows under the resume you pressed, not below a long list.
      const at = live?.about && [...out.querySelectorAll("li")].find((li) => li.of === live.about);
      if (at) at.append(said); else out.after(said);
      note.textContent = asking ? "Getting your resumes from Job Radar…" : (q ? (hits.length ? `${hits.length} found${hits.length > most ? `, showing ${most}. Type more to narrow it down.` : ""}` : `No resume matches "${q}".`)
        : !resumes.length ? "No resumes yet. Add one in My details, or connect Job Radar." : mine.length ? "" : here.length ? `${here.length === 1 ? "1 resume is" : `${here.length} resumes are`} already built for this company.` : "No resume is built for this company yet. These are your newest, or search all of them.")
        + (listError ? ` The list from Job Radar is missing: ${listError}` : "");
    };
    find.oninput = show;
    live = { said, show, learn };
    if (!listed && !asking) asking = listBuilt().catch((e) => { listError = e.message; }).finally(() => { asking = null; });
    asking?.then(() => { show(); learn(); });
    show();
    if (listed) learn();
    watchJob();
    return [makeBox().el, h("h3", { textContent: "Resume" }), find, note, out, said, h("small", { textContent: box ? `Attach may send the file to ${location.hostname} straight away.` : "I can't see a resume box on this page. Download the file and add it yourself, or press the icon again once the box shows." })];
  }

  function draw(message = "") {
    if (checked) return drawReview();
    const filled = fields.filter((f) => f.state === "filled").length, needs = fields.filter((f) => f.state === "needs"), opt = fields.filter((f) => f.state === "optional" && f.label);
    const list = (fs) => h("ul", {}, ...fs.map((f) => h("li", {}, h("button", { onclick: () => { f.el.scrollIntoView({ block: "center", behavior: "smooth" }); f.els[0].focus({ preventScroll: true }); } }, (f.label || "Unlabelled field").replace(/\s*[*✱]\s*/g, " ").slice(0, 90), h("small", { textContent: f.why || "" })))));
    const go = auto && h("button", { className: "b go", textContent: needs.length ? "Save my answers and continue" : "Continue", onclick: async () => { await remember(); chrome.runtime.sendMessage({ type: "continue" }); } });
    const parts = oddParts(), kids = [head(`Filled ${filled}, ${needs.length + parts.length} left for you`), h("p", { textContent: "Check everything before you submit. I never submit for you." })];
    if (auto) kids.push(h("p", { textContent: auto.last ? "This is the last page. Read it through, then press the site's own Submit button." : "Fill in what's listed, then continue. I'll go to the next page." }), ...(auto.last ? [] : [go]));
    else kids.push(...finder()); // on a page you opened yourself, picking the resume comes first
    for (const part of parts) {
      const rows = odd.filter((r) => r.part === part), n = HISTORY[part].mine().length;
      kids.push(h("h3", { textContent: oddLine(part) }), h("p", { textContent: "The site probably wrote these from an uploaded file. I left them alone." }), h("ul", {}, ...rows.slice(0, 6).map((r) => h("li", {}, h("button", { onclick: () => r.box.scrollIntoView({ block: "center", behavior: "smooth" }) }, r.title.slice(0, 70))))), ...(rows.length > 6 ? [h("small", { textContent: `and ${rows.length - 6} more` })] : []),
        h("div", { className: "row tight" }, h("button", { className: "b go", textContent: n ? `Remove ${rows.length > 1 ? "these" : "this"} and use my details` : `Remove ${rows.length > 1 ? "these" : "this"}`, onclick: async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = "Working…"; await useMine(part).catch((x) => draw(x.message)); } })));
    }
    const guessed = oddSkills().map((t) => t.name);
    if (guessed.length) kids.push(h("h3", { textContent: `${guessed.length} skill${guessed.length > 1 ? "s" : ""} not in your details` }), h("p", { textContent: `The site lists ${guessed.join(", ")}. Keep only what is true.` }), h("div", { className: "row tight" }, h("button", { className: "b", textContent: guessed.length > 1 ? "Remove these skills" : "Remove this skill", onclick: async (e) => { e.currentTarget.disabled = true; await dropSkills(guessed).catch((x) => draw(x.message)); } })));
    if (needs.length) kids.push(h("h3", { textContent: "Needs you" }), list(needs));
    if (agreed().length) kids.push(h("h3", { textContent: "Agreed to for you. Read before you submit" }), list(agreed().map((f) => ({ ...f, why: "Untick it if you don't agree" }))));
    const noted = fields.filter((f) => f.note && f.state === "filled").map((f) => ({ ...f, why: f.note }));
    const terms = toAccept();
    if (terms.length) kids.push(h("h3", { textContent: "Yours to read and accept" }), list(terms.map((el) => ({ el, els: [el], label: el.textContent.trim(), why: "Open it, read it, and accept it if you agree" }))));
    kids.push(attachedBox());
    if (extras()) kids.push(h("p", { textContent: `This box also asks for your ${extras()}. Please add that yourself.` }));
    if (noted.length) kids.push(h("h3", { textContent: "Filled, but please check" }), list(noted));
    if (opt.length) kids.push(h("h3", { textContent: "Optional, left blank" }), list(opt));
    if (auto) kids.push(...finder());
    const status = h("p", { textContent: message });
    status.setAttribute("role", "status");
    kids.push(h("div", { className: "row" },
      h("button", { className: "b", textContent: "Remember my answers", title: "Saves what you typed into the questions I couldn't answer", onclick: async () => { const n = await remember(); draw(n ? `Saved ${n} answer${n > 1 ? "s" : ""} for next time.` : "Nothing new to save. Answer a question above first."); } }),
      h("button", { className: "b", textContent: "Fill again", onclick: () => run("again") }), settings()), status);
    mount(...kids);
  }
  // "Read and accept the privacy statement" as a link: it opens the text, and accepting it is yours.
  const toAccept = () => [...document.querySelectorAll("a,button,[role=button]")].filter((x) => visible(x) && /^(please )?(read|review) (and|&) (accept|agree to)\b/i.test(x.textContent.trim())).slice(0, 3);
  function drawReview() {
    const { ok, wrong, missing } = checked, left = fields.filter((f) => f.kind !== "file" && f.required && f.el.isConnected && !current(f));
    const list = (xs) => h("ul", {}, ...xs.map((x) => h("li", {}, h("div", { className: "it" }, x.q || x, x.why ? h("small", { textContent: x.why }) : ""))));
    const n = wrong.length + left.length, kids = [head(n ? `${n} to check before you submit` : ok.length ? "Nothing looks wrong" : "Please check this page yourself")];
    kids.push(h("p", { textContent: ok.length ? "I compared this page with your details. Read it through too, then press the site's own Submit button." : "I couldn't match anything here with your details. Read it through, then press the site's own Submit button." }));
    if (n) kids.push(h("h3", { textContent: "Check these" }), list([...wrong, ...left.map((f) => ({ q: plain(f), why: "Yours to fill in on this page" }))]));
    if (missing.length) kids.push(h("h3", { textContent: "Not found on this page" }), h("small", { textContent: "Some sites don't show everything here." }), list(missing));
    kids.push(attachedBox());
    if (ok.length) kids.push(h("h3", { textContent: "Matches your details" }), list(ok));
    kids.push(h("div", { className: "row" }, h("button", { className: "b", textContent: "Check again", onclick: () => run("again") }), settings()));
    mount(...kids);
  }
  const showEmpty = () => { resumes ??= []; mount(head("No form found here"), h("p", { textContent: "Open the application form itself, then click the icon again. If the form opens after an Apply button, press that first." }), ...finder(), h("div", { className: "row" }, settings())); };

  const showError = (why) => mount(head("Something on this page stopped me"), h("p", { textContent: "Nothing was submitted. Please fill this page yourself." }), h("p", { textContent: `What went wrong: ${why}` }), settings());
  const showNote = (title, message) => mount(head(title), h("p", { textContent: message }), settings());
  const last = () => { if (auto) { auto.last = true; draw(); } };
  return { run, again, isReview, summary, last, showEmpty, showError, showNote };
})();
