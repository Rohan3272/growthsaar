{
  const root = document.documentElement;
  const y = document.getElementById("year");
  if (y) y.textContent = String(new Date().getFullYear());

  // Header gains a soft shadow once the page scrolls.
  const hdr = document.querySelector(".hdr");
  const onScroll = () => { if (hdr) hdr.classList.toggle("scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Gentle reveal: blocks fade up, rising lines draw in, as they enter the view.
  if (root.classList.contains("anim") && "IntersectionObserver" in window) {
    window.__rv = true;
    const blocks = document.querySelectorAll(".card, .plan, .pillar, .person, .steps li, .faq details, .answer, .facts li, .tbl, .chips li, .ticks li, .gal .shot");
    blocks.forEach(el => {
      if (el.closest(".hero")) return;
      el.classList.add("rv");
      const sibs = Array.from(el.parentElement.children);
      el.style.transitionDelay = (sibs.indexOf(el) % 6) * 90 + "ms";
    });
    const reveal = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        en.target.classList.add("seen");
        reveal.unobserve(en.target);
        // Once settled, hover should respond quickly rather than wait for the stagger.
        setTimeout(() => { en.target.style.transitionDelay = ""; }, 1400);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    document.querySelectorAll(".rv, .rule").forEach(el => reveal.observe(el));
  } else {
    document.querySelectorAll(".rule").forEach(el => el.classList.add("seen"));
  }

}

// Enquiry forms: post to Web3Forms in the background, which emails the enquiry to GrowthSaar.
{
  const EMAIL = "official.growthsaar@gmail.com";
  document.querySelectorAll("form.gs-form").forEach(form => {
    const note = form.querySelector(".sent");
    const btn = form.querySelector('button[type="submit"]');
    const say = (text, ok) => { note.textContent = text; note.classList.toggle("err", !ok); note.style.display = "block"; note.focus(); };
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (form.querySelector('[name="_honey"]').value) return;
      const key = form.querySelector('[name="access_key"]');
      if (key && key.value.indexOf("PASTE_") === 0) { say("Sorry, our form isn't connected yet. Please email us at " + EMAIL + " and we'll reply within one working day.", false); return; }
      btn.disabled = true; btn.textContent = "Sending…";
      try {
        // Give up after 25 seconds so a blocked connection never leaves the button on "Sending…".
        const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 25000);
        const res = await fetch(form.getAttribute("action"), {
          method: "POST", headers: { Accept: "application/json" }, body: new FormData(form), signal: ctrl.signal
        }).finally(() => clearTimeout(timer));
        const out = await res.json().catch(() => ({}));
        if (res.status === 422 && out.message) { say(out.message, false); btn.disabled = false; btn.textContent = "Send enquiry"; return; }
        if (!res.ok || out.success !== true) throw new Error(out.message || "failed");
        form.reset();
        try { localStorage.setItem("gs_lead_sent", "1"); } catch (err) {}
        btn.textContent = "Sent ✓";
        location.href = "thankyou.html";
        return;
      } catch (err) {
        say("Sorry, we couldn't send that just now. Please email us at " + EMAIL + " and we'll reply within one working day.", false);
      }
      btn.disabled = false; btn.textContent = "Send enquiry";
    });
  });
  if (/[?&]sent=1/.test(location.search)) {
    const n = document.querySelector("#contact-form .sent");
    if (n) { n.textContent = "Thank you! Your enquiry has reached our inbox."; n.style.display = "block"; }
  } else if (/[?&]error=1/.test(location.search)) {
    const n = document.querySelector("#contact-form .sent");
    if (n) { n.textContent = "Sorry, we couldn't send that just now. Please email us at " + EMAIL + "."; n.classList.add("err"); n.style.display = "block"; }
  }
}

// "Wanna Grow?" popup: opens from the header button, and once per visit on its own.
{
  const d = document.getElementById("lead");
  if (d && "HTMLDialogElement" in window) {
    const open = () => { if (!d.open && !document.querySelector("dialog[open]")) d.showModal(); };
    // Every contact-type button opens the form here instead of leaving the page.
    const sel = d.querySelector('select[name="Service"]');
    document.querySelectorAll('[data-lead], a.btn[href="contact.html"], a.more[href="contact.html"]').forEach(a => {
      if (a.closest("#lead")) return;
      a.addEventListener("click", e => {
        e.preventDefault();
        const want = a.dataset.service;
        if (sel && want) [...sel.options].forEach(o => { if (o.text === want) sel.value = o.value || o.text; });
        open();
      });
    });
    d.querySelector(".lead-x").addEventListener("click", () => d.close());
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
    let seen = false, sent = false;
    try { seen = sessionStorage.getItem("gs_lead_seen") === "1"; sent = localStorage.getItem("gs_lead_sent") === "1"; } catch (err) {}
    const onContact = !!document.getElementById("contact-form") || !!document.getElementById("ty-count");
    if (!seen && !sent && !onContact) {
      let t;
      const auto = () => {
        clearTimeout(t); window.removeEventListener("scroll", onScroll);
        try { sessionStorage.setItem("gs_lead_seen", "1"); } catch (err) {}
        open();
      };
      const onScroll = () => { if (window.scrollY > (document.body.scrollHeight - innerHeight) * 0.45) auto(); };
      t = setTimeout(auto, 12000);
      window.addEventListener("scroll", onScroll, { passive: true });
    }
  }
}

// Services menu: hovering or focusing a service shows its details; Escape closes the menu.
{
  document.querySelectorAll(".dd").forEach(dd => {
    const t = dd.querySelector(".dd-t");
    const items = dd.querySelectorAll(".mi");
    const panes = dd.querySelectorAll(".md");
    const show = slug => {
      items.forEach(i => i.classList.toggle("on", i.dataset.s === slug));
      panes.forEach(p => { p.hidden = p.dataset.s !== slug; });
    };
    items.forEach(i => { i.addEventListener("mouseenter", () => show(i.dataset.s)); i.addEventListener("focus", () => show(i.dataset.s)); });
    const set = v => t.setAttribute("aria-expanded", v ? "true" : "false");
    dd.addEventListener("mouseenter", () => { dd.classList.remove("shut"); set(true); });
    dd.addEventListener("mouseleave", () => set(false));
    dd.addEventListener("focusin", () => set(true));
    dd.addEventListener("focusout", e => { if (!dd.contains(e.relatedTarget)) set(false); });
    dd.addEventListener("keydown", e => { if (e.key === "Escape") { dd.classList.add("shut"); set(false); t.focus(); } });
    t.addEventListener("focus", () => dd.classList.remove("shut"));
  });
}

// Lightbox for portfolio screenshots.
{
  const links = document.querySelectorAll("a[data-lb]");
  if (links.length && "HTMLDialogElement" in window) {
    const d = document.createElement("dialog");
    d.className = "lb";
    d.setAttribute("aria-label", "Image preview");
    d.innerHTML = '<img alt=""><button type="button" aria-label="Close">×</button>';
    document.body.appendChild(d);
    const img = d.querySelector("img");
    d.querySelector("button").addEventListener("click", () => d.close());
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
    links.forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      const src = a.querySelector("img");
      img.src = a.href; img.alt = src ? src.alt : "";
      d.showModal();
    }));
  }
}

// Hide portfolio images that fail to load, so no broken-image icons show.
document.querySelectorAll(".shot img, .browser img").forEach(im => {
  const hide = () => { const a = im.closest(".shot") || im.closest(".browser"); if (a) a.style.display = "none"; };
  if (im.complete && im.naturalWidth === 0 && im.src) hide(); else im.addEventListener("error", hide);
});

// Background motion graphics: drifting glows, a slow dot grid and self-drawing growth lines.
// Added by script so page content stays clean; paused off-screen; skipped for reduced-motion visitors.
{
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const lines = [
    "M-20 520 H260 L330 470 L380 500 L520 380 H700 L760 330 L800 360 L1000 210 L1220 120",
    "M-20 600 H180 L240 560 L300 585 L460 470 H640 L720 420 L760 445 L960 300 L1220 230",
    "M-20 440 H120 L200 400 L240 420 L400 320 H560 L610 290 L660 310 L880 170 L1220 60"
  ];
  const build = (host, rich, card) => {
    const fx = document.createElement("div");
    fx.className = "bgfx" + (rich ? " rich" : "") + (card ? " cardfx" : "");
    fx.setAttribute("aria-hidden", "true");
    let html = '<i class="orb o1"></i><i class="orb o2"></i>' + (rich ? '<i class="orb o3"></i>' : "") + '<i class="grid"></i>';
    if (card) {
      const d = lines[Math.floor(Math.random() * lines.length)];
      html += `<svg class="glines" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice"><path class="gl" d="${d}" pathLength="1" style="animation-delay:-${(Math.random() * 12).toFixed(1)}s"/></svg>`;
    }
    if (rich) {
      html += '<svg class="glines" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice">' +
        lines.map((d, i) => `<path class="gl g${i}" d="${d}" pathLength="1"/>`).join("") + "</svg>";
      html += '<i class="glow"></i>';
    }
    fx.innerHTML = html;
    host.classList.add("has-fx");
    host.prepend(fx);
    return fx;
  };
  if (!calm) {
    const hosts = [];
    // Motion only behind the main tagline (the top section of each page).
    document.querySelectorAll(".hero").forEach(h => hosts.push(build(h, true)));
    // Only animate what is on screen.
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => es.forEach(en => en.target.classList.toggle("on", en.isIntersecting)), { rootMargin: "80px" });
      hosts.forEach(f => io.observe(f));
    } else hosts.forEach(f => f.classList.add("on"));
    // Soft glow that follows the pointer inside the top section.
    if (matchMedia("(pointer: fine)").matches) {
      document.querySelectorAll(".hero.has-fx").forEach(h => {
        const g = h.querySelector(".glow");
        h.addEventListener("pointermove", e => {
          const r = h.getBoundingClientRect();
          g.style.setProperty("--x", (e.clientX - r.left) + "px");
          g.style.setProperty("--y", (e.clientY - r.top) + "px");
          g.style.opacity = "1";
        });
        h.addEventListener("pointerleave", () => { g.style.opacity = "0"; });
      });
    }
  }
  // Thin reading-progress bar along the top.
  const bar = document.createElement("div");
  bar.className = "progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  const upd = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  addEventListener("scroll", upd, { passive: true }); addEventListener("resize", upd); upd();
}

// Thank-you page: count down, then return to the home page (unless the visitor chooses to stay).
{
  const box = document.getElementById("ty-count");
  if (box) {
    let left = 15;
    const num = box.querySelector("b");
    const t = setInterval(() => {
      left -= 1; num.textContent = left;
      if (left <= 0) { clearInterval(t); location.href = "index.html"; }
    }, 1000);
    box.querySelector(".ty-stay").addEventListener("click", () => {
      clearInterval(t); box.textContent = "No rush. Take a look around whenever you're ready.";
    });
  }
}

// Phones: three-line menu button opens and closes the main menu.
{
  const hdr = document.querySelector(".hdr"), t = document.querySelector(".menu-t");
  if (hdr && t) {
    const set = on => { hdr.classList.toggle("open", on); t.setAttribute("aria-expanded", on); t.setAttribute("aria-label", on ? "Close menu" : "Open menu"); };
    t.addEventListener("click", () => set(!hdr.classList.contains("open")));
    document.querySelectorAll("#site-nav a:not(.dd-t)").forEach(a => a.addEventListener("click", () => set(false)));
    document.addEventListener("keydown", e => { if (e.key === "Escape") set(false); });
    // Any touch or click outside the header closes the menu (iPhones skip "click" on plain content).
    document.addEventListener("pointerdown", e => { if (hdr.classList.contains("open") && !hdr.contains(e.target)) set(false); });
    const shade = document.createElement("div");
    shade.className = "menu-shade"; shade.setAttribute("aria-hidden", "true");
    shade.addEventListener("click", () => set(false));
    document.body.appendChild(shade);
  }
}

// Phones: tapping "Services" in the menu opens its list of services instead of leaving the page.
{
  const phone = matchMedia("(max-width: 760px)");
  document.querySelectorAll(".nav .dd > .dd-t").forEach(t => t.addEventListener("click", e => {
    if (!phone.matches) return;
    e.preventDefault();
    const dd = t.parentElement, on = !dd.classList.contains("mopen");
    dd.classList.toggle("mopen", on);
    t.setAttribute("aria-expanded", on);
  }));
}

// Hero dashboard: KPI numbers count up the first time the dashboard is on screen.
{
  const nums = document.querySelectorAll(".hero .num[data-to]");
  if (nums.length && matchMedia("(prefers-reduced-motion: no-preference)").matches && "IntersectionObserver" in window) {
    const fmt = (el, v) => {
      const f = el.dataset.fmt;
      el.textContent = f === "rs" ? "₹" + Math.round(v) : f === "x" ? v.toFixed(1) + "×" : Math.round(v).toLocaleString("en-IN");
    };
    const run = el => {
      const to = parseFloat(el.dataset.to), t0 = performance.now(), dur = 1400;
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); fmt(el, to * e); if (k < 1) requestAnimationFrame(step); };
      fmt(el, 0); setTimeout(() => requestAnimationFrame(t => { requestAnimationFrame(step); }), 450);
    };
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { run(en.target); io.unobserve(en.target); } }), { threshold: .6 });
    nums.forEach(n => io.observe(n));
  }
}

// Page illustrations animate inside their SVG. They load lazily (often before you reach them),
// so replay the animation the first time each one actually scrolls into view.
{
  const pics = document.querySelectorAll('.pic img[src$=".svg"]');
  if (pics.length && "IntersectionObserver" in window && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      const img = en.target; io.unobserve(img);
      img.src = img.src.split("#")[0] + "#play";   // a new fragment restarts the SVG's own animation
    }), { threshold: .35 });
    pics.forEach(p => io.observe(p));
  }
}

// Portfolio website cards: the browser frame "loads" when it scrolls into view. On touch screens
// (no hover) the screenshot also scrolls through the page once, so phone visitors see the whole site.
{
  const frames = document.querySelectorAll(".browser");
  if (frames.length && "IntersectionObserver" in window && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    const touch = matchMedia("(hover: none)").matches;
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      const b = en.target; io.unobserve(b);
      b.classList.add("loaded");
      if (touch) setTimeout(() => b.classList.add("tour"), 900);
    }), { threshold: .5 });
    frames.forEach(f => io.observe(f));
  }
}
