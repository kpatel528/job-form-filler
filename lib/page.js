// Reads the page an apply run has open: is the job still there, is this the form, which button comes next?
// It can press Apply and Next. It has no way to press Submit: those buttons are recognised only so the run stops there.
// Sites whose terms ban automated tools are never read, not even inside a frame.
globalThis.__jrPage ??= /(^|\.)(linkedin\.com|indeed\.com|jobright\.ai|csjobs\.ca)$/.test(location.hostname) ? null : (() => {
  const T = (s) => (s || "").replace(/[\s\u00a0]+/g, " ").trim();
  function* walk(root) { for (const el of root.querySelectorAll("*")) { yield el; if (el.shadowRoot) yield* walk(el.shadowRoot); } }
  const visible = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none"; };
  const name = (el) => T(el.innerText || el.value || el.getAttribute("aria-label")).slice(0, 80);

  const CLOSED = /(job|position|posting|role|vacancy|opportunity|requisition|page)( you('| a)re (looking for|trying to (view|access)))?[^.]{0,60}(no longer (available|open|active|accepting|posted|exists?)|(has|have|is|was) (been |now |already |currently )?(filled|closed|expired|removed|deactivated|not available|unavailable)|does(n't| not) exist|(could|can)(n't| ?not) be found|not found)|no longer accepting applications|applications? (are|is|have|has) (now |been )?closed|this (job|position|posting) is closed|sorry,? (this|the) (job|position|posting)[^.]{0,60}(expired|closed|filled|gone)|offre[^.]{0,40}(n'est plus disponible|expiree?)|404 (error|not found|page)|error 404/i;
  // Only wording that says it was sent. "Thank you for your interest" also stands above forms, and "once your application has been submitted" on review pages.
  const DONE = /(thank you|thanks|merci)[^.!]{0,40}(for (applying|(submitting |sending )?your (application|submission))|d'avoir postule)|(?<!\b(once|after|when|if|until|before|unless|as soon as)\b[^.!?]{0,80})(application (has been |was |is )?(successfully )?(submitted|received|sent)\b|application (has been |was )(successfully )?completed\b|we('ve| have) received your application|(successfully|you('ve| have)) (applied|submitted your))/i;
  const LISTING = /\b(my|your|submitted|active|past) applications\b|application status|date submitted/i; // a list of several applications says nothing about this one
  const WALL = /verify(ing)? (that )?you are (a )?human|are you (a )?(human|robot)|checking your browser|unusual (traffic|activity)|access denied|just a moment\.\.\.|press (&|and) hold/i;
  const NOT = /linked ?in|indeed|google|facebook|apple\b|microsoft|seek|glassdoor|easy apply|quick apply|autofill|save|alert|filter|share|refer|later|learn|how to|resume builder|coupon|sort|clear|reset|cookie|guest/i;
  const APPLY = [/^apply manually$/i, /^(apply|apply now|apply here|apply online|apply today|apply for (this |the )?(job|role|position|opportunity|internship)( now| online)?|apply to (this )?(job|role|position)|(start|begin)( your| my| an?| the)? application|start applying|application|i'?m interested|postuler( maintenant| en ligne)?|apply (on|at) (the )?(company|employer)('s)? (web ?)?site)$/i];
  const NEXT = /^(next|continue|proceed|next step|next page|save (and|&) (continue|next|proceed)|continue (to|with) (the )?(next|application|review).*|go to next.*|review( (my |your )?application)?|suivant|continuer|enregistrer et continuer)$/i;
  const SUBMIT = /^(submit|send|finish|complete)( (my|your|the|this))?( application| form| my application)?( now)?$|^submit\b|^(apply|apply now|confirm (and|&) (submit|apply)|soumettre.*|envoyer.*|postuler)$/i;
  // "Show more" on a description: opened so the whole text is read. "See all" and the like are left out: they lead to other jobs.
  const MORE = /^[+▾▼⌄\s]*((show|read|see|view|load|expand) more( details| info| information| text| about (this|the) (job|role|position))?|(show|read|see|view|expand)( the)? (full|entire|complete|whole)( job)? (description|posting|details|text)|(expand|show)( the)?( job)? description|more details|continue reading|(voir|afficher|lire) (plus|la suite)|(voir|afficher|lire) la description complete)[\s.…▾▼⌄>›+]*$/i;
  const PROSE = "[data-automation-id=jobPostingDescription],[class*=description i],[id*=description i],[class*=posting i],[class*=job-detail i],article,main,[role=main]";
  const OTHER = "[class*=similar i],[class*=related i],[class*=recommend i],[id*=similar i],[id*=related i],[id*=recommend i],[class*=review i],[class*=benefit-list i],form,aside";
  const CHROME = "nav,footer,[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=pagination i],[class*=carousel i],[aria-label*=pagination i],[aria-label*=calendar i],[class*=datepicker i]";

  // Every button and box on the page, found in one pass and shared by everything that looks at the page at that moment.
  const BUTTON = "button,a[href],[role=button],input[type=submit],input[type=button]", BOX = "input:not([type=hidden],[type=submit],[type=button],[type=search],[type=image]),select,textarea,[role=combobox],button[aria-haspopup=listbox]";
  let seen = null;
  const all = () => { if (seen) return seen; const got = []; for (const el of walk(document)) if (el.matches(`${BUTTON},${BOX}`) && !el.closest(CHROME)) got.push(el); return got; };
  function buttons() {
    const out = [];
    for (const el of all()) if (el.matches(BUTTON) && visible(el)) { const n = name(el).replace(/[→›»>\s]+$/, ""); if (n) out.push([n, el]); }
    return out;
  }
  const off = (el) => el.disabled || el.getAttribute("aria-disabled") === "true";
  function find() {
    const b = buttons(), pick = (rx) => b.find(([n]) => rx.test(n) && !NOT.test(n))?.[1];
    let apply = pick(APPLY[0]) || pick(APPLY[1]);
    // An "Apply" button inside a form with boxes to fill is that form's submit button, so it is never pressed.
    if (apply && (apply.form || apply.closest("form") || off(apply) ||
        /submit|finish|create account|send application|soumettre/i.test([apply.title, apply.getAttribute("aria-label")].join(" ")))) apply = undefined;
    return { apply, next: b.findLast(([n, el]) => NEXT.test(n) && !/linked ?in|indeed|google|facebook|apple\b|guest/i.test(n) && !off(el))?.[1], submit: b.findLast(([n]) => SUBMIT.test(n) && !NOT.test(n))?.[1] };
  }

  function inputs() {
    const list = [];
    for (const el of all()) if (el.matches(BOX) && (visible(el) || el.type === "file")) list.push(el);
    return list;
  }

  // Opens what hides part of the description. Each button is pressed once, and never one that leaves the page or belongs to a form.
  const opened = new WeakSet(); let pressed = 0;
  function openMore() {
    let n = 0;
    for (const el of document.querySelectorAll("button,[role=button],a,summary,[aria-expanded=false]")) {
      if (n >= 4) break;
      if (opened.has(el) || el.form || el.closest("form") || !el.closest(PROSE) || el.closest(OTHER) || el.closest(CHROME) || !visible(el) || !MORE.test(name(el).normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) continue;
      const a = el.closest("a[href]"), to = a?.getAttribute("href") || "";
      if (a && !/^(#|javascript:\s*(void|;|$))/i.test(to)) continue;
      opened.add(el); el.click(); n++; pressed++;
    }
    return n;
  }

  // The posting's text: the structured data most career sites publish for search engines, else the largest block of prose.
  function posting(more = true) {
    let part = null;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const all = [JSON.parse(s.textContent)].flat().flatMap((x) => x?.["@graph"] || x), p = all.find((x) => [x?.["@type"]].flat().includes("JobPosting"));
        if (p?.description) {
          const d = new DOMParser().parseFromString(p.description, "text/html"), again = /<\w+[^>]*>/.test(d.body.textContent) ? new DOMParser().parseFromString(d.body.textContent, "text/html") : d;
          again.querySelectorAll("li,p,br,div,h1,h2,h3,h4").forEach((x) => x.append("\n"));
          const jd = again.body.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/\n\s*\n+/g, "\n").trim().slice(0, 30000);
          if (jd.length >= 600 && !/(\.\.\.|…)$/.test(jd)) return { jd, title: T(p.title), until: p.validThrough || "" };
          part = { jd, title: T(p.title), until: p.validThrough || "" }; // cut short: the page itself may say more
        }
      } catch { /* not JSON we can read */ }
    }
    if (more) openMore();
    let best = "";
    for (const el of document.querySelectorAll(PROSE)) {
      if (el.closest("nav,footer,form") || !visible(el)) continue;
      const t = el.innerText.trim();
      if (t.length > best.length) best = t;
    }
    if (part && part.jd.length >= best.length) return part;
    return { jd: (best.length > 300 ? best : document.body?.innerText || "").trim().slice(0, 30000), title: part?.title || "", until: part?.until || "" };
  }

  const heads = () => T([document.title, ...[...document.querySelectorAll("h1,h2,h3,[role=alert],[role=status]")].filter(visible).map((x) => x.innerText)].join(" | ")).slice(0, 3000);
  const boxes = (ins) => `${ins.length}|${ins.slice(0, 12).map((x) => x.id || x.name).join()}`;
  const signature = (ins, top, body) => `${location.href}|${boxes(ins)}|${top.slice(0, 200)}|${body.length >> 6}`;
  const BUSY = "[aria-busy=true],[role=progressbar]:not([aria-valuenow]),[class*=spinner i],[class*=skeleton i],[class*=loader i]:not([class*=uploader i])";
  // The quick look, for telling whether the page has stopped changing. `net` counts what it has fetched so far.
  function glance() {
    return { sig: signature(inputs(), heads(), T(document.body?.innerText?.slice(0, 60000))), net: performance.getEntriesByType("resource").length, busy: [...document.querySelectorAll(BUSY)].slice(0, 20).some(visible) };
  }

  function look() {
    const before = pressed; // "Show more" is only pressed on a job page: on a form, or a page you may be typing in, nothing is.
    // Pressing "Show more" can add boxes and buttons, so what was found before it isn't used after it.
    seen = all();
    try {
      const ins = inputs(), p = posting(!ins.some((x) => x.type === "password" || x.type === "file" || x === document.activeElement));
      if (pressed === before) return { ...read(p, ins), grew: false };
      seen = null;
      seen = all();
      return { ...read(p, inputs()), grew: true };
    } finally { seen = null; }
  }
  function read(p, ins) {
    const body = T(document.body?.innerText?.slice(0, 60000)), top = heads();
    const { apply, next, submit } = find();
    const gone = p.until && !isNaN(Date.parse(p.until)) && Date.parse(p.until) < Date.now() - 2 * 864e5;
    const files = ins.filter((x) => x.type === "file").length, secret = ins.filter((x) => (x.type === "password" || /passw|pwd|mot de passe/i.test(`${x.name} ${x.id} ${[...(x.labels || [])].map((l) => l.textContent).join(" ")}`)) && visible(x)).length, open = ins.filter((x) => x.type !== "password").length;
    // An application that makes your account on the same page is a form to fill, not a page to sign in on.
    const account = secret === 2 && open >= 6 && (files > 0 || [...document.querySelectorAll(".attachmentField")].some(visible) || !!(submit || apply)), password = !account && ins.some((x) => x.type === "password" && visible(x));
    const form = !password && (files > 0 || open >= 4 || (open >= 1 && !!(next || (submit && !apply))));
    const short = body.length < 1500, status = performance.getEntriesByType("navigation")[0]?.responseStatus || 0;
    const wall = WALL.test(document.title) || (short && WALL.test(body)) || (short && !!document.querySelector('iframe[src*="challenges.cloudflare.com"],iframe[src*="captcha-delivery.com"],iframe[src*="hcaptcha.com"]'));
    return {
      url: location.href, title: document.title, status, form, files, fields: open, account, password, signup: ins.filter((x) => x.type === "password" && visible(x)).length > 1, wall,
      done: !form && !password && !submit && !next && (DONE.test(top) || (short && !LISTING.test(body) && DONE.test(body))),
      closed: !form && !apply && (CLOSED.test(top) || (short && CLOSED.test(body)) || [404, 410].includes(status) || gone) ? (T(top.match(CLOSED)?.[0] || body.match(CLOSED)?.[0]) || (gone ? `The posting expired on ${String(p.until).slice(0, 10)}` : `The page answered ${status}`)).slice(0, 160) : "",
      apply: apply ? name(apply) : "", next: next ? name(next) : "", submit: submit ? name(submit) : "",
      jd: p.jd, jobTitle: p.title, sig: signature(ins, top, body), key: `${location.href}|${boxes(ins)}`,
    };
  }

  // Opens Apply. A link that wants a new tab is returned instead, so the run can go there in this one.
  function openApply() {
    const { apply } = find();
    if (!apply) return { ok: false };
    const a = apply.closest("a[href]");
    if (a && /^https?:/.test(a.href) && a.href.split("#")[0] !== location.href.split("#")[0]) return { ok: true, href: a.href };
    apply.click();
    return { ok: true };
  }
  function openNext() {
    const { next } = find();
    if (!next || SUBMIT.test(name(next)) || (next.form && next.type === "submit") ||
        /submit|finish|create account|send application|soumettre/i.test([name(next), next.title, next.getAttribute("aria-label")].join(" "))) return false;
    next.click();
    return true;
  }
  // Turns optional cookies down on a cookie notice. One that can only be accepted is left for you.
  const NOTICE = "[id*=cookie i],[class*=cookie i],[aria-label*=cookie i],[data-automation-id*=cookie i],[id*=onetrust i]", KNOWN = "#onetrust-reject-all-handler,#CybotCookiebotDialogBodyButtonDecline,#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll,#truste-consent-required,[data-automation-id=legalNoticeDeclineButton]";
  const REFUSE = /^(reject|decline|refuse|deny)( all)?( (optional|additional|non[- ]?(essential|necessary)))?( cookies)?$|^((use|allow|accept|only|strictly) )*(necessary|essential|required)( cookies)?( only)?$|^continue without accepting$|^(tout refuser|refuser( tout| les cookies)?|continuer sans accepter)$/i;
  const refused = new WeakSet();
  function noCookies() {
    const about = (el) => { const b = el.closest(NOTICE), d = el.closest("[role=dialog],[role=alertdialog],[aria-modal=true]"); return (!!b && !b.matches("body,html,form") && /cookie/i.test(b.innerText)) || (!!d && /(we|site|nous)\b.{0,60}\bcookies|cookies? (policy|settings|preferences|notice)/i.test(T(d.innerText))); };
    const b = [...document.querySelectorAll("button,a,[role=button],input[type=button]")].find((x) => !refused.has(x) && visible(x) && (x.matches(KNOWN) || (REFUSE.test(name(x)) && about(x))));
    if (!b || (b.tagName === "A" && /^https?:/i.test(b.getAttribute("href") || ""))) return false;
    if (b.form && b.type === "submit") return false;
    refused.add(b); b.click();
    return true;
  }
  const errors = () => [...document.querySelectorAll("[role=alert],[aria-invalid=true],[class*=error i]:not(body,html,form)")].filter(visible).map((x) => T(x.innerText)).filter((x) => x && x.length < 200).slice(0, 4);
  return { look, glance, noCookies, openApply, openNext, openMore, errors, MORE, CLOSED, DONE, NEXT, SUBMIT, APPLY, NOT };
})();
