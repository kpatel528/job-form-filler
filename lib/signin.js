// Fills a known application system's own sign-in and sign-up pages with the email and password you saved on My details.
// It presses Sign In, or the link to the sign-up form. It never presses Create Account: that's yours. It ticks the terms only with your switch on My details.
globalThis.__jrSignIn ??= (() => {
  const T = (s) => (s || "").replace(/[\s\u00a0]+/g, " ").trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none"; };
  const IN = /^(sign in|log ?in|login|se connecter|connexion)$/i, UP = /^(create (an |your )?account|sign up|register|register now|new user\??|creer un compte|créer un compte)$/i;
  const passwords = () => [...document.querySelectorAll("input[type=password]")].filter(visible);
  const mode = () => { const n = passwords().length; return n === 0 ? "" : n === 1 ? "in" : "up"; };
  // The boxes that belong with the password: same form, or the same block of the page.
  function group() {
    const p = passwords()[0];
    if (p.form) return p.form;
    let x = p.parentElement;
    while (x.parentElement && x !== document.body && !x.querySelector("input[type=email],input[type=text],input:not([type])")) x = x.parentElement;
    return x;
  }
  const trap = (el) => /beecatcher|honeypot|website/i.test(`${el.getAttribute("data-automation-id")} ${el.name} ${el.id}`) || /robots/i.test([...(el.labels || [])].map((l) => l.textContent).join(" "));
  const emailBoxes = () => { const all = [...group().querySelectorAll("input")].filter((x) => ["email", "text", ""].includes(x.getAttribute("type") || "") && visible(x) && !trap(x)); const named = all.filter((x) => /e-?mail|user|login|courriel/i.test(`${x.name} ${x.id} ${x.getAttribute("data-automation-id")} ${x.autocomplete} ${x.type} ${[...(x.labels || [])].map((l) => l.textContent).join(" ")}`)); return named.length ? named : all.length === 1 ? all : []; };
  function put(el, v) {
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    for (const t of ["input", "change"]) el.dispatchEvent(new Event(t, { bubbles: true }));
    el.blur();
  }
  const named = (rx, root) => [...root.querySelectorAll("button,a,[role=button],[role=link],input[type=submit]")].filter((x) => visible(x) && rx.test(T(x.getAttribute("aria-label") || x.innerText || x.value)));
  // Puts the saved email and password in. Whether it worked is all that is reported back.
  function fill({ email, password }) {
    if (!mode()) return false;
    const boxes = emailBoxes(), pw = passwords();
    if (window !== window.top || !boxes.length || boxes.some(x => x.value && x.value !== email) ||
        pw.some(x => x.value && x.value !== password)) return false;
    boxes.forEach((x) => put(x, email));
    pw.forEach((x) => put(x, password));
    return boxes.every((x) => x.value === email) && pw.every((x) => x.value === password);
  }
  // An application with its own sign-up in it: empty email boxes and both password boxes, and nothing else.
  function choose({ email, password }) {
    const pw = passwords();
    if (window !== window.top || pw.length !== 2 || pw.some((x) => x.value && x.value !== password)) return false;
    const mail = [...document.querySelectorAll("input")].filter((x) => ["email", "text", ""].includes(x.getAttribute("type") || "") && visible(x) && !trap(x) && /e-?mail|courriel/i.test([...(x.labels || [])].map((l) => l.textContent).join(" ")));
    for (const x of mail) if (!x.value) put(x, email);
    pw.forEach((x) => put(x, password));
    return pw.every((x) => x.value === password);
  }
  // The sign-up form's terms box. Returns whether every box that must be ticked now is.
  function agree() {
    const boxes = [...group().querySelectorAll("input[type=checkbox]")].filter((x) => !trap(x) && [x, x.parentElement, ...(x.labels || [])].some(visible));
    const says = (x) => T([...(x.labels || [])].map((l) => l.innerText).join(" ") || document.getElementById(x.getAttribute("aria-labelledby"))?.innerText || x.getAttribute("aria-label") || x.parentElement.innerText);
    const terms = boxes.filter((x) => globalThis.__jffMatch.agreeable(says(x)));
    for (const x of terms) if (!x.checked) x.click();
    return terms.length > 0 && terms.every((x) => x.checked);
  }
  async function signIn(creds) {
    if (mode() !== "in" || !fill(creds)) return false;
    await sleep(300);
    // The page's own menu may have a Sign In too, so take the one that belongs with the password.
    let x = group(), b;
    for (let i = 0; i < 5 && x && !b; i++, x = x.parentElement) b = named(IN, x).at(-1);
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }
  // Goes from the sign-up form to the sign-in form, or back.
  function go(to) {
    const id = document.querySelector(`[data-automation-id=${to === "in" ? "signInLink" : "createAccountLink"}]`), b = id && visible(id) ? id : named(to === "in" ? IN : UP, document.querySelector("main,[role=main],[role=dialog]") || document.body).find((x) => x.type !== "submit");
    if (!b) return false;
    b.click();
    return true;
  }
  const says = () => [...new Set([...document.querySelectorAll("[data-automation-id=errorMessage],[role=alert],[class*=error i]:not(body,html,form)")].filter(visible).map((x) => T(x.innerText)).filter((x) => x && x.length < 200))].slice(0, 2).join(" ");
  return { mode, fill, choose, agree, signIn, go, says };
})();
