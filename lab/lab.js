/* X-Ray Lab: score a business's Google presence out of 100 and build a pitch report.
   Data: Google Places (Maps JavaScript API) + PageSpeed Insights, plus a short manual checklist.
   The API key lives only in this browser (localStorage), never in the site's files. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const CFG = window.LAB_CONFIG || {};
const EMAIL = "official.growthsaar@gmail.com";
const SITE = "growthsaar.com";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del: k => { try { localStorage.removeItem(k); } catch (e) {} }
};

/* ============================ LOCK SCREEN ============================ */
// The password is never stored: only a PBKDF2 hash (with salt) sits in lab-config.js.
async function derive(pass) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(CFG.salt || ""), iterations: CFG.iterations || 200000, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function unlocked() {
  if (!CFG.passHash) return false;
  try { return sessionStorage.getItem("gs_lab") === CFG.passHash || localStorage.getItem("gs_lab") === CFG.passHash; } catch (e) { return false; }
}
function showApp() { $("gate").hidden = true; $("app").hidden = false; init(); }
$("gate-form").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("gate-msg"); msg.textContent = "Checking…";
  const h = await derive($("gate-pass").value);
  if (h !== CFG.passHash) { msg.textContent = "That password isn't right."; $("gate-pass").select(); return; }
  try { sessionStorage.setItem("gs_lab", h); if ($("gate-remember").checked) localStorage.setItem("gs_lab", h); } catch (err) {}
  $("gate-pass").value = ""; msg.textContent = "";
  showApp();
});

let started = false;
function init() {
  if (started) return; started = true;
  wire();
  refreshHistoryCount();
  const draft = store.get("gs_lab_draft", null);
  if (draft) applyState(draft); else render();
}

/* ============================ FIELDS ============================ */
const F = {
  name: "f-name", category: "f-category", area: "f-area", website: "f-website",
  phone: "f-phone", hours: "f-hours", photos: "f-photos", claimed: "f-claimed", desc: "f-desc",
  rating: "f-rating", reviews: "f-reviews", recent: "f-recent", replies: "f-replies",
  posts: "f-posts", products: "f-products", booking: "f-booking", freshphotos: "f-freshphotos",
  perf: "f-perf", seo: "f-seo", a11y: "f-a11y", bp: "f-bp", rank: "f-rank", ai: "f-ai", notes: "f-notes"
};
let meta = { placeId: "", address: "", mapsUrl: "", auditedAt: "" };

function readState() {
  const s = {};
  for (const [k, id] of Object.entries(F)) { const el = $(id); s[k] = el.type === "checkbox" ? el.checked : el.value.trim(); }
  return { ...s, meta: { ...meta } };
}
function applyState(st, autoKeys = []) {
  for (const [k, id] of Object.entries(F)) {
    if (!(k in st)) continue;
    const el = $(id);
    if (el.type === "checkbox") el.checked = !!st[k]; else el.value = st[k] ?? "";
    const tgt = el.type === "checkbox" ? el.closest("label") : el;
    tgt.classList.toggle("auto", autoKeys.includes(k));
  }
  if (st.meta) meta = { ...meta, ...st.meta };
  showBiz();
  render();
}
function showBiz() {
  const has = !!($(F.name).value || meta.address || meta.mapsUrl);
  $("biz-card").hidden = !has;
  $("biz-name").textContent = $(F.name).value || "Business";
  $("biz-addr").textContent = meta.address || $(F.area).value || "";
  const map = $("biz-map");
  map.hidden = !meta.mapsUrl; if (meta.mapsUrl) map.href = meta.mapsUrl;
  const cat = $(F.category).value || "their service", area = $(F.area).value || "their area";
  $("rank-q").textContent = searchQuery();
}
// The search a customer would type: "<category> in <area>".
function searchQuery() {
  const cat = ($(F.category).value || "").trim(), area = ($(F.area).value || "").split(",")[0].trim();
  return cat && area ? `${cat.toLowerCase()} in ${area}` : cat || area ? `${(cat || $(F.name).value || "").toLowerCase()} ${area}`.trim() : "their service + area";
}
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;

/* ============================ SCORING ============================ */
/* 100 points in four groups. Each item: points earned, max, what's missing, and how GrowthSaar fixes it.
   "lift" = share of the lost points GrowthSaar can realistically win back in ~90 days. */
const SVC = {
  local: "Local SEO and Google Business Profile management",
  seo: "SEO",
  web: "Website development",
  social: "Social media marketing",
  ads: "Google and Meta Ads",
  aeo: "AEO and GEO (AI search)",
  dash: "Power BI dashboards"
};
function score(s) {
  const items = [];
  const add = (group, label, got, max, lift, gap, fix, svc) => items.push({ group, label, got: Math.max(0, Math.min(max, got)), max, lift, gap, fix, svc });
  const site = s.website;
  const socialOnly = /(facebook|instagram|justdial|indiamart|linktr\.ee|wa\.me|business\.site)/i.test(site);
  const hasSite = !!site && !socialOnly;

  // A. Google Business Profile (25)
  add("Google Business Profile", "Website linked on the profile", hasSite ? 5 : (socialOnly ? 2 : 0), 5, 1,
    site ? "The profile links to a social page or directory, not a real website." : "No website on the profile, so every click goes nowhere.",
    "We build a fast, mobile-first website and link it to the profile, so Google visitors land on a page built to convert.", "web");
  add("Google Business Profile", "Phone number listed", s.phone ? 4 : 0, 4, 1,
    "No phone number, so people can't tap to call.", "We add and verify the right number and turn on call tracking.", "local");
  add("Google Business Profile", "Opening hours listed", s.hours ? 4 : 0, 4, 1,
    "No opening hours. Google ranks profiles with hours higher, and customers skip businesses that look closed.", "We set regular and holiday hours and keep them updated.", "local");
  const ph = num(s.photos) ?? 0;
  add("Google Business Profile", "Enough photos", ph >= 10 ? 4 : ph >= 5 ? 2 : ph >= 1 ? 1 : 0, 4, 1,
    `Only ${ph} photo${ph === 1 ? "" : "s"}. Profiles with plenty of good photos get far more calls and direction requests.`, "We plan and upload a full photo set: storefront, team, work and products.", "local");
  add("Google Business Profile", "Profile claimed by the owner", s.claimed === "yes" ? 5 : s.claimed === "no" ? 0 : 2.5, 5, 1,
    s.claimed === "no" ? "The profile isn't claimed: anyone can suggest changes, and the owner can't reply or post." : "Not checked whether the owner has claimed the profile.",
    "We claim and verify the profile and set the owner up as its manager.", "local");
  add("Google Business Profile", "Business description written", s.desc ? 3 : 0, 3, 1,
    "No business description, which is wasted space for keywords and trust.", "We write a keyword-rich description that tells Google and AI assistants exactly what they offer and where.", "local");

  // B. Reviews (30)
  const r = num(s.rating), n = num(s.reviews), d = num(s.recent);
  add("Reviews and reputation", "Star rating", r == null ? 0 : r >= 4.7 ? 10 : r >= 4.5 ? 8 : r >= 4.2 ? 6 : r >= 4 ? 4 : r >= 3.5 ? 2 : 0, 10, .3,
    r == null ? "No rating yet." : `Rated ${r.toFixed(1)}★. Most customers filter out anything under 4.5.`,
    "We set up a simple review request system (QR code, WhatsApp link) so happy customers lift the average.", "local");
  add("Reviews and reputation", "Number of reviews", n == null ? 0 : n >= 200 ? 10 : n >= 100 ? 8 : n >= 50 ? 6 : n >= 20 ? 4 : n >= 5 ? 2 : 0, 10, .6,
    `${n ?? 0} reviews. Competitors with more reviews win the top map spots.`, "We run a steady review campaign so new reviews come in every week.", "local");
  add("Reviews and reputation", "Recent reviews", d == null ? 0 : d <= 14 ? 5 : d <= 30 ? 4 : d <= 90 ? 2 : 0, 5, 1,
    d == null ? "Couldn't see when the last review came in." : `The latest review is ${d} days old. Google and customers both favour recent activity.`,
    "Our review system keeps fresh reviews coming in every month.", "local");
  add("Reviews and reputation", "Owner replies to reviews", s.replies === "most" ? 5 : s.replies === "some" ? 2 : s.replies === "none" ? 0 : 1, 5, 1,
    s.replies === "some" ? "The owner replies to only some reviews; unanswered reviews look like nobody is listening." : s.replies === "none" ? "No owner replies to reviews; unanswered reviews look like nobody is listening." : "Not checked whether the owner replies to reviews.",
    "We reply to every review, good and bad, within 48 hours in the owner's voice.", "local");

  // C. Activity (15)
  add("Activity and engagement", "Posts in the last 30 days", s.posts ? 5 : 0, 5, 1,
    "No recent Google posts, so the profile looks inactive.", "We publish weekly Google posts: offers, updates and work examples.", "social");
  add("Activity and engagement", "Products or services listed", s.products ? 4 : 0, 4, 1,
    "No products or services listed, so the profile doesn't show what they sell.", "We list every service and product with prices and photos.", "local");
  add("Activity and engagement", "Booking, messages or Q&A in use", s.booking ? 3 : 0, 3, 1,
    "No booking link, messaging or answered questions.", "We add a booking or WhatsApp link and seed answers to common questions.", "local");
  add("Activity and engagement", "Fresh photos (last 3 months)", s.freshphotos ? 3 : 0, 3, 1,
    "No new photos recently.", "We add new photos every month.", "social");

  // D. Website and search (30)
  const perf = num(s.perf), seo = num(s.seo), a11y = num(s.a11y), bp = num(s.bp);
  add("Website and search", "Mobile speed", hasSite && perf != null ? perf / 10 : 0, 10, 1,
    !hasSite ? "No website to test." : perf == null ? "Speed not tested yet." : `Mobile speed score ${perf}/100. Slow pages lose most visitors before they load.`,
    "We build or rebuild the site hand-coded for speed, aiming for 90+ on Google's mobile test.", "web");
  add("Website and search", "On-page SEO", hasSite && seo != null ? seo * .08 : 0, 8, 1,
    !hasSite ? "No website for Google to rank." : seo == null ? "SEO not tested yet." : `Google's SEO check scores the site ${seo}/100.`,
    "We fix titles, descriptions, headings, schema markup and local keywords on every page.", "seo");
  add("Website and search", "Accessibility and best practices", hasSite && a11y != null && bp != null ? (a11y + bp) / 200 * 2 : 0, 2, 1,
    !hasSite ? "No website." : "The site has accessibility or technical issues flagged by Google.", "We fix contrast, labels, security and browser errors.", "web");
  add("Website and search", "Secure (https)", hasSite && !/^http:\/\//i.test(site) ? 3 : 0, 3, 1,
    !hasSite ? "No website." : "The website isn't on https, so browsers mark it \"Not secure\".", "We move the site to https with a free certificate.", "web");
  add("Website and search", "Shows up on Google for their service", s.rank === "top3" ? 5 : s.rank === "page1" ? 3 : s.rank === "none" ? 0 : 1, 5, .6,
    s.rank === "page1" ? `For "${(s.meta && s.meta.searchQuery) || "their service"}" they're on page 1 but not in the top 3 map results, where most clicks go.` : s.rank === "none" ? `Not on page 1 of Google for "${(s.meta && s.meta.searchQuery) || "their service"}", so new customers never see them.` : "Ranking not checked.",
    "Our local SEO targets the top 3 map results for their main services and area.", "seo");
  const q = (s.meta && s.meta.searchQuery) || "their service in their area";
  const rivals = ((s.meta && s.meta.competitors) || []).map(c => c.name).slice(0, 2).join(" and ");
  add("Website and search", "Recommended by Google's AI answers", s.ai === "yes" ? 2 : s.ai === "no" ? 0 : 1, 2, .6,
    `When people search "${q}", Google's AI Overview recommends ${rivals || "other businesses"} instead.`,
    "We optimise the profile, website and directory listings so Google's AI Overview and assistants like ChatGPT name them (AEO and GEO).", "aeo");

  // What each item is about, what it says when it's good, and whether we actually know it.
  const KEY = ["website", "phone", "hours", "photos", "claimed", "desc", "rating", "reviews", "recent", "replies",
               "posts", "products", "booking", "freshphotos", "perf", "seo", "a11y", "website", "rank", "ai"];
  const host = (site || "").replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  const WIN = [
    `A real website (${host}) is linked, so Google visitors have somewhere to go.`,
    "Phone number listed, so customers can tap to call.",
    "Opening hours are listed, so people know when to visit.",
    `${ph} photos on the profile.`,
    "The owner has claimed the profile and controls it.",
    "Has a business description.",
    `${r != null ? r.toFixed(1) : ""}★ rating: better than most competitors.`,
    `${n} reviews: strong social proof.`,
    `Fresh reviews: the latest is only ${d} day${d === 1 ? "" : "s"} old.`,
    "The owner replies to most reviews.",
    "Posted on Google in the last 30 days.",
    "Products or services are listed on the profile.",
    "Booking, messaging or Q&A is in use.",
    "New photos added in the last 3 months.",
    `Fast on mobile: ${perf}/100 on Google's test.`,
    `Strong on-page SEO: ${seo}/100 on Google's check.`,
    "Few accessibility or technical issues.",
    "Secure (https) website.",
    s.rank === "top3" ? `In the top 3 map results for "${q}".` : `Shows on page 1 of Google for "${q}".`,
    `Google's AI Overview already recommends them for "${q}".`
  ];
  const unsure = new Set((s.meta && s.meta.unsure) || []);
  items.forEach((it, i) => {
    it.key = KEY[i]; it.win = WIN[i];
    const v = s[it.key];
    it.unknown = unsure.has(it.key) ||
      (["claimed", "replies", "rank"].includes(it.key) && !v) ||
      (it.key === "ai" && (!v || v === "noai")) ||
      (["rating", "reviews", "recent"].includes(it.key) && (v === "" || v == null)) ||
      (["perf", "seo", "a11y"].includes(it.key) && hasSite && (v === "" || v == null));
  });
  const total = items.reduce((a, i) => a + i.got, 0);
  // Conservative: only 80% of what is recoverable, and never above 92, so the pitch never over-promises.
  const potential = Math.min(92, Math.max(total, items.reduce((a, i) => a + i.got + (i.max - i.got) * i.lift * 0.8, 0)));
  const groups = {};
  for (const i of items) { const g = groups[i.group] || (groups[i.group] = { got: 0, max: 0 }); g.got += i.got; g.max += i.max; }
  return { items, total: Math.round(total), potential: Math.round(potential), groups, hasSite };
}
function grade(t) {
  if (t >= 85) return { label: "Excellent", color: "#1d7a4f" };
  if (t >= 70) return { label: "Good, with gaps", color: "#3b7d3a" };
  if (t >= 50) return { label: "Needs work", color: "#b7791f" };
  return { label: "Losing customers online", color: "#c3361f" };
}

/* ============================ RENDER ============================ */
let last = null;
function render() {
  const st = readState();
  const res = score(st);
  last = { st, res };
  const empty = !st.name && !st.rating && !st.reviews;
  const t = empty ? 0 : res.total;
  const g = grade(t);
  $("g-score").textContent = t;
  const bar = $("g-bar");
  bar.style.strokeDashoffset = 326.7 * (1 - t / 100);
  bar.style.stroke = empty ? "var(--red)" : g.color;
  $("gauge").setAttribute("aria-label", `Score ${t} out of 100`);
  $("g-grade").textContent = empty ? "Add a business to start" : g.label;
  $("g-grade").style.color = empty ? "" : g.color;
  $("g-pot").textContent = empty ? "–" : `${res.potential}/100`;
  $("cats").innerHTML = Object.entries(res.groups).map(([k, v]) =>
    `<li><div class="row"><span>${esc(k)}</span><b>${Math.round(v.got)}/${v.max}</b></div><div class="bar"><i style="width:${empty ? 0 : (v.got / v.max * 100).toFixed(1)}%"></i></div></li>`).join("");
  showBiz();
  renderReport();
  store.set("gs_lab_draft", st);
}

function renderReport() {
  const { st, res } = last;
  if (!st.name && !st.rating && !st.reviews) {
    $("doc").innerHTML = '<div class="doc-empty"><b>No business yet</b>Paste their Google profile above. The report builds itself here.</div>';
    return;
  }
  const g = grade(res.total);
  const lostPts = i => i.max - i.got;
  const gain = i => lostPts(i) * i.lift * 0.8;
  const strengths = res.items.filter(i => !i.unknown && i.got >= i.max * 0.7).sort((a, b) => b.max - a.max);
  let gaps = res.items.filter(i => !i.unknown && lostPts(i) >= 0.5 && i.got < i.max * 0.7);
  // No website: one clear gap instead of five "no website" lines.
  if (!res.hasSite) {
    const web = gaps.filter(i => ["website", "perf", "seo", "a11y"].includes(i.key));
    if (web.length > 1) {
      gaps = gaps.filter(i => !web.includes(i));
      gaps.push({ label: "No website", key: "website", svc: "web", lift: 1, max: web.reduce((a, i) => a + i.max, 0), got: web.reduce((a, i) => a + i.got, 0),
        gap: st.website ? "The profile only links to a social page or directory, so there's no real website for Google to rank or customers to trust." : "No website, so every click from Google goes nowhere and there's nothing for Google to rank for their services.",
        fix: "We build a fast, hand-coded, mobile-first website with on-page SEO built in, and link it to the Google profile so visitors land on a page made to turn them into customers." });
    }
  }
  gaps.sort((a, b) => lostPts(b) - lostPts(a));
  const unknown = res.items.filter(i => i.unknown && lostPts(i) >= 0.5);
  const name = st.name || "This business";
  const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const logo = document.querySelector("#doc-logo-src")?.innerHTML || LOGO;
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

  // One-paragraph summary a business owner can read in 10 seconds.
  const top = gaps.slice(0, 3);
  const summary = `${esc(name)} scores <b>${res.total}/100</b> on its Google presence (${esc(g.label.toLowerCase())}). ` +
    (strengths.length ? `It already does some things well: ${strengths.slice(0, 2).map(i => esc(lower(i.label))).join(" and ")}. ` : "") +
    (top.length ? `The biggest gaps are ${top.map(i => esc(lower(i.label))).join(", ").replace(/, ([^,]*)$/, " and $1")}, costing ${fmt(top.reduce((a, i) => a + lostPts(i), 0))} points between them. ` : "") +
    (res.potential > res.total ? `Fixing these could take it to about <b>${res.potential}/100</b> in 90 days, which means more calls, direction requests and website visits from people already searching for them.` : "");

  // The plan: one block per GrowthSaar service, biggest win first.
  const plan = {};
  for (const i of gaps) { const p = plan[i.svc] || (plan[i.svc] = { pts: 0, fixes: [] }); p.pts += gain(i); if (!p.fixes.includes(i.fix)) p.fixes.push(i.fix); }
  const planList = Object.entries(plan).sort((a, b) => b[1].pts - a[1].pts);

  $("doc").innerHTML = `
  <div class="doc-top">${logo}<div class="meta">Google presence X-Ray<br>${esc(date)}</div></div>
  <h1>${esc(name)}</h1>
  <p class="mute" style="margin:0 0 18px">${esc(meta.address || st.area || "")}${st.category ? " · " + esc(st.category) : ""}</p>
  <div class="doc-hero">
    <div class="hero-score"><div class="big">${res.total}<small>/100</small></div><span class="gr" style="background:${g.color}">${esc(g.label)}</span></div>
    <div>${Object.entries(res.groups).map(([k, v]) => `<div class="catrow"><span>${esc(k)}</span><div class="bar"><i style="width:${(v.got / v.max * 100).toFixed(1)}%"></i></div><b>${Math.round(v.got)}/${v.max}</b></div>`).join("")}</div>
  </div>
  <p class="summary">${summary}</p>

  <div class="pc">
    <div class="pc-col pros"><h2><span class="ico">✓</span>Strengths</h2>
      ${strengths.length ? `<ul>${strengths.map(i => `<li>${esc(i.win)}</li>`).join("")}</ul>` : `<p class="mute">Nothing stands out yet. That's the opportunity.</p>`}
    </div>
    <div class="pc-col cons"><h2><span class="ico">!</span>Weaknesses</h2>
      ${gaps.length ? `<ul>${gaps.map(i => `<li>${esc(i.gap)}</li>`).join("")}</ul>` : `<p class="mute">No major weaknesses found.</p>`}
    </div>
  </div>

  ${(meta.competitors || []).length ? `<h2>Who customers see instead</h2>
  <p class="mute" style="margin-top:-4px">The top map results when someone searches "${esc(meta.searchQuery || "")}" on Google${st.rank === "top3" ? "; they're in there too" : ". These businesses get most of the calls"}.</p>
  <table class="rivals"><thead><tr><th>Business</th><th>Rating</th><th>Reviews</th></tr></thead><tbody>
  ${meta.competitors.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.rating)}★</td><td>${Number(c.reviews).toLocaleString("en-IN")}</td></tr>`).join("")}
  <tr class="you"><td>${esc(name)} <small>(this business)</small></td><td>${st.rating ? esc(st.rating) + "★" : "–"}</td><td>${st.reviews ? Number(st.reviews).toLocaleString("en-IN") : "–"}</td></tr>
  </tbody></table>` : ""}

  ${gaps.length ? `<h2>What GrowthSaar will do</h2>
  <p class="mute" style="margin-top:-4px">Each fix, and the points it should add back to the score.</p>
  <ol class="find-list">${gaps.map(i => `<li><div class="h"><span>${esc(i.label)}</span><span class="pts">+${fmt(gain(i))} pts</span></div><p><b class="lbl">Now:</b> ${esc(i.gap)}</p><p class="fix"><b class="lbl">Our fix:</b> ${esc(i.fix)}</p></li>`).join("")}</ol>` : ""}

  ${planList.length ? `<h2>Your 90-day plan</h2><div class="xr-plan">${planList.map(([k, p]) => `<div class="plan-card"><div class="h"><b>${esc(SVC[k])}</b><span class="pts">+${fmt(p.pts)} pts</span></div><ul>${p.fixes.map(f => `<li>${esc(f)}</li>`).join("")}</ul></div>`).join("")}</div>` : ""}

  ${unknown.length ? `<h2>To confirm on our call</h2><p class="mute" style="margin-top:-4px">We couldn't check these from the outside. They may already be fine.</p><ul class="todo">${unknown.map(i => `<li>${esc(i.label)}</li>`).join("")}</ul>` : ""}

  <div class="proj">
    <div class="proj-n"><span>${res.total}</span><i aria-hidden="true">→</i><b>${res.potential}</b></div>
    <div class="proj-t"><strong>Where this could be in about 90 days with GrowthSaar</strong>
    <p>We also track how often AI assistants like ChatGPT and Gemini recommend the business, and report every result on a live dashboard.</p></div>
  </div>
  ${st.notes ? `<h2>Notes</h2><p>${esc(st.notes).replace(/\n/g, "<br>")}</p>` : ""}
  <div class="foot"><span>GrowthSaar · Digital marketing agency in Mumbai, with analytics built in</span><span>${EMAIL} · ${SITE}</span></div>`;
}
const fmt = x => (Math.round(x * 10) / 10).toString().replace(/\.0$/, "");
const LOGO = `<svg viewBox="-4 4 315 72" role="img" aria-label="GrowthSaar"><g transform="translate(0,8)"><rect width="64" height="64" rx="14" fill="#17191E"/><path d="M11 22H39L51 10" fill="none" stroke="#E0442E" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><polyline points="44,10 51,10 51,17" fill="none" stroke="#E0442E" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><text x="25" y="43" text-anchor="middle" font-family="Poppins, Arial, sans-serif" font-weight="600" font-size="34" fill="#fff">g</text></g><text x="80" y="54" font-family="Poppins, Arial, sans-serif" font-weight="600" font-size="38" textLength="214" fill="#17191E">growthsaar</text><path d="M80 31H294L307 18" fill="none" stroke="#E0442E" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><polyline points="299,18 307,18 307,26" fill="none" stroke="#E0442E" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function pitchText() {
  const { st, res } = last;
  const top = res.items.filter(i => !i.unknown && i.max - i.got >= 1).sort((a, b) => (b.max - b.got) - (a.max - a.got)).slice(0, 3);
  const good = res.items.find(i => !i.unknown && i.got >= i.max * 0.7 && i.max >= 5);
  return `Hi${st.name ? " " + st.name + " team" : ""}! We ran a free Google presence check on your business and it scored ${res.total}/100.\n\n` +
    (good ? `What's working: ${good.win}\n\n` : "") +
    `The 3 biggest gaps:\n${top.map((i, k) => `${k + 1}. ${i.gap}`).join("\n")}\n\n` +
    `We think it can reach about ${res.potential}/100 in 90 days. Happy to walk you through the full report on a free 20-minute call.\n\n` +
    `GrowthSaar · ${SITE} · ${EMAIL}`;
}

/* ============================ GOOGLE PLACES ============================ */
let mapsReady = null;
function loadMaps(key) {
  if (mapsReady) return mapsReady;
  mapsReady = new Promise((resolve, reject) => {
    window.gm_authFailure = () => { mapsReady = null; reject(new Error("Google rejected the API key. Check it's correct, the Maps JavaScript API and Places API (New) are on, and this site is allowed in its restrictions.")); };
    window.__gsMapsReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__gsMapsReady`;
    s.async = true;
    s.onerror = () => { mapsReady = null; reject(new Error("Couldn't load Google Maps. Check the internet connection.")); };
    document.head.appendChild(s);
  });
  return mapsReady;
}
// Turn whatever was pasted into a text search (+ location hint where the link has one).
function parseInput(raw) {
  const q = raw.trim();
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|g\.co|share\.google)\//i.test(q))
    return { short: true };
  if (/^https?:\/\//i.test(q)) {
    try {
      const u = new URL(q);
      const at = u.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || q.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
      const loc = at ? { lat: +at[1], lng: +at[2] } : null;
      const place = u.pathname.match(/\/place\/([^/]+)/);
      if (place) return { text: decodeURIComponent(place[1].replace(/\+/g, " ")), loc };
      const qq = u.searchParams.get("q") || u.searchParams.get("query");
      if (qq) return { text: qq, loc };
    } catch (e) {}
    return { bad: true };
  }
  return { text: q };
}
const FIELDS_LIST = ["id", "displayName", "formattedAddress", "rating", "userRatingCount", "primaryTypeDisplayName"];
const FIELDS_FULL = ["id", "displayName", "formattedAddress", "location", "rating", "userRatingCount", "reviews", "photos", "regularOpeningHours",
  "websiteURI", "nationalPhoneNumber", "internationalPhoneNumber", "primaryTypeDisplayName", "businessStatus", "googleMapsURI", "addressComponents"];

async function search(raw) {
  const msg = $("find-msg"), list = $("find-results");
  msg.className = "note"; list.innerHTML = "";
  const key = store.get("gs_lab_key", "");
  const p = parseInput(raw);
  // Free mode: no Places API (it needs Google billing). Link straight to their profile so the
  // details can be copied across by hand; the website test still runs free on the key.
  if (!key || !store.get("gs_lab_places", false)) {
    const isUrl = /^https?:\/\//i.test(raw.trim());
    meta = { ...meta, placeId: "", mapsUrl: isUrl ? raw.trim() : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(raw.trim()), auditedAt: new Date().toISOString() };
    if (p.text && !$(F.name).value) $(F.name).value = p.text;
    render();
    window.open(meta.mapsUrl, "_blank", "noopener");
    msg.className = "note ok";
    msg.innerHTML = `Their Google profile opened in a new tab. There, press <b>Ctrl+A</b> then <b>Ctrl+C</b>, come back and paste into the box above: the report builds itself. ` +
      (key ? "The website speed test runs by itself." : "Add a free PageSpeed key in <b>Settings</b> to test their website automatically.");
    $("paste-in").focus();
    return;
  }
  if (p.short) { msg.className = "note err"; msg.textContent = "Short share links (maps.app.goo.gl) can't be opened from a web page. Open the link, then copy the long address from the browser bar, or just type the business name and area."; return; }
  if (p.bad) { msg.className = "note err"; msg.textContent = "That doesn't look like a Google Maps place link. Try the business name and area instead."; return; }
  if (!key) {
    msg.className = "note err";
    msg.innerHTML = `Add your Google API key in <b>Settings</b> to fetch data automatically, or fill in the details below by hand.`;
    if (!$(F.name).value) { $(F.name).value = p.text; render(); }
    return;
  }
  msg.textContent = "Searching Google…"; $("find-btn").disabled = true;
  try {
    await loadMaps(key);
    const { Place } = await google.maps.importLibrary("places");
    const req = { textQuery: p.text, fields: FIELDS_LIST, maxResultCount: 5, language: "en", region: "in" };
    if (p.loc) req.locationBias = p.loc;
    const { places } = await Place.searchByText(req);
    if (!places || !places.length) { msg.textContent = "No matching business found. Try adding the area or city."; return; }
    msg.textContent = places.length === 1 ? "One match, loading it…" : "Pick the right business:";
    list.innerHTML = places.map((pl, i) => `<li><button type="button" data-i="${i}"><span><b>${esc(pl.displayName)}</b><small>${esc(pl.formattedAddress || "")}${pl.primaryTypeDisplayName ? " · " + esc(pl.primaryTypeDisplayName) : ""}</small></span><span class="r">${pl.rating ? esc(pl.rating.toFixed(1)) + "★ (" + (pl.userRatingCount || 0) + ")" : "No rating"}</span></button></li>`).join("");
    list.querySelectorAll("button").forEach(b => b.addEventListener("click", () => loadPlace(places[+b.dataset.i])));
    if (places.length === 1) loadPlace(places[0]);
  } catch (e) {
    msg.className = "note err"; msg.textContent = friendly(e);
  } finally { $("find-btn").disabled = false; }
}
function friendly(e) {
  const m = String(e && e.message || e);
  if (/billing|not enabled|PERMISSION_DENIED|API_KEY|RefererNotAllowed|ApiNotActivated|403/i.test(m))
    return "Google refused the request: " + m.slice(0, 160) + " Check the key in Settings, that billing is on, and that Places API (New) is enabled.";
  return m.slice(0, 220);
}
async function loadPlace(pl) {
  const msg = $("find-msg");
  msg.className = "note"; msg.textContent = "Fetching profile details…";
  try {
    await pl.fetchFields({ fields: FIELDS_FULL });
    const reviews = pl.reviews || [];
    const newest = reviews.map(r => r.publishTime && new Date(r.publishTime).getTime()).filter(Boolean).sort((a, b) => b - a)[0];
    const comp = pl.addressComponents || [];
    const pick = t => (comp.find(c => (c.types || []).includes(t)) || {}).longText;
    const area = [pick("sublocality_level_1") || pick("sublocality") || pick("neighborhood"), pick("locality")].filter(Boolean).join(", ");
    const st = {
      name: pl.displayName || "", category: pl.primaryTypeDisplayName || "", area, website: pl.websiteURI || "",
      phone: !!(pl.nationalPhoneNumber || pl.internationalPhoneNumber), hours: !!(pl.regularOpeningHours && pl.regularOpeningHours.weekdayDescriptions),
      photos: (pl.photos || []).length, rating: pl.rating != null ? pl.rating : "", reviews: pl.userRatingCount != null ? pl.userRatingCount : "",
      recent: newest ? Math.max(0, Math.round((Date.now() - newest) / 864e5)) : "",
      perf: "", seo: "", a11y: "", bp: ""
    };
    meta = { placeId: pl.id, address: pl.formattedAddress || "", mapsUrl: pl.googleMapsURI || "", auditedAt: new Date().toISOString() };
    const auto = ["name", "category", "area", "website", "phone", "hours", "photos", "rating", "reviews", "recent"].filter(k => st[k] !== "" && st[k] !== false);
    applyState(st, auto);
    $("find-results").innerHTML = "";
    msg.className = "note ok";
    msg.textContent = `Loaded from Google${pl.businessStatus && pl.businessStatus !== "OPERATIONAL" ? " (Google marks it " + pl.businessStatus.toLowerCase().replace(/_/g, " ") + ")" : ""}. Now tick the checklist${st.website ? " and run the PageSpeed test" : ""}.`;
    if (st.website) runPSI();
  } catch (e) { msg.className = "note err"; msg.textContent = friendly(e); }
}

/* ============================ PAGESPEED ============================ */
// Turn Google's error into a plain sentence that says what to do.
function psiError(status, data, hasKey) {
  const e = data.error || {}, m = String(e.message || ""), why = JSON.stringify(e.details || e.errors || "") + m;
  if (/API_KEY_INVALID|API key not valid/i.test(why)) return "Google says the API key isn't valid. Open Settings and paste the key again (it starts with AIza).";
  if (/REFERER|referer|referrer/i.test(why)) return `Your key doesn't allow this website yet. In Google Cloud > Credentials > your key > Website restrictions, add ${location.origin}/* and save, wait 5 minutes, then try again.`;
  if (/SERVICE_DISABLED|has not been used|is disabled/i.test(why)) return "The PageSpeed Insights API isn't turned on for your key's project. Enable it at console.cloud.google.com/apis/library/pagespeedonline.googleapis.com, wait a minute, then try again.";
  if (/API_KEY_SERVICE_BLOCKED|are blocked/i.test(why)) return "Your key's API restrictions block PageSpeed. In Google Cloud > Credentials > your key > API restrictions, tick PageSpeed Insights API and save.";
  if (status === 429 || /quota|RATE_LIMIT/i.test(why)) return hasKey ? "Google's daily limit for your key is used up (25,000 tests a day, so this is rare). Try again tomorrow." : "Google's shared free limit is used up. Add your own free key in Settings.";
  if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS|NO_FCP|unable to reliably load|NOT_HTML|ERR_/i.test(why)) return "Google couldn't load their website: it may be down, very slow, or blocking Google's test. Open the website yourself to check; if it doesn't load, that itself is a gap to pitch.";
  if (status >= 500) return "Google's test service had a hiccup. Wait a minute and click \"Run the website test again\".";
  return "Couldn't test the site: " + (m || "error " + status).slice(0, 180);
}
async function runPSI() {
  const site = $(F.website).value.trim(), msg = $("psi-msg");
  msg.className = "note";
  if (!site) { msg.className = "note err"; msg.textContent = "Add their website first."; return; }
  if (!/^https?:\/\//i.test(site)) { $(F.website).value = "https://" + site; }
  const url = $(F.website).value.trim();
  $("psi-btn").disabled = true;
  msg.textContent = "Testing the site on Google's mobile test (about 20–40 seconds)…";
  const key = store.get("gs_lab_key", "");
  const base = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&category=seo&category=accessibility&category=best-practices&url=" + encodeURIComponent(url);
  try {
    const res = await fetch(base + (key ? "&key=" + encodeURIComponent(key) : ""));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(psiError(res.status, data, !!key));
    const c = data.lighthouseResult.categories, pct = x => x && x.score != null ? Math.round(x.score * 100) : "";
    const st = { perf: pct(c.performance), seo: pct(c.seo), a11y: pct(c.accessibility), bp: pct(c["best-practices"]) };
    for (const [k, v] of Object.entries(st)) { $(F[k]).value = v; $(F[k]).classList.add("auto"); }
    msg.className = "note ok"; msg.textContent = `Done: mobile speed ${st.perf}, SEO ${st.seo}.`;
    render();
  } catch (e) {
    msg.className = "note err";
    msg.textContent = e instanceof TypeError ? "Couldn't reach Google. Check the internet connection and try again." : String(e.message || e);
  }
  finally { $("psi-btn").disabled = false; }
}

/* ============================ HISTORY ============================ */
function refreshHistoryCount() { $("hist-count").textContent = store.get("gs_lab_hist", []).length; }
function saveAudit() {
  const { st, res } = last;
  if (!st.name) { $("save-msg").className = "note err"; $("save-msg").textContent = "Add the business name first."; return; }
  const h = store.get("gs_lab_hist", []);
  const entry = { id: meta.placeId || st.name, name: st.name, area: st.area, score: res.total, date: new Date().toISOString(), state: st };
  const i = h.findIndex(x => x.id === entry.id);
  if (i >= 0) h.splice(i, 1);
  h.unshift(entry); store.set("gs_lab_hist", h.slice(0, 60));
  refreshHistoryCount();
  $("save-msg").className = "note ok"; $("save-msg").textContent = "Saved in this browser.";
}
function openHistory() {
  const h = store.get("gs_lab_hist", []);
  $("hist-list").innerHTML = h.length ? h.map((x, i) => `<li><span class="s">${x.score}</span><span class="n">${esc(x.name)}<small>${esc(x.area || "")} · ${new Date(x.date).toLocaleDateString("en-IN")}</small></span><button type="button" class="chip" data-open="${i}">Open</button><button type="button" class="chip ghost" data-del="${i}" aria-label="Delete ${esc(x.name)}">✕</button></li>`).join("") : "<li>No saved audits yet.</li>";
  $("hist-list").querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => { const x = h[+b.dataset.open]; applyState(x.state); $("dlg-history").close(); }));
  $("hist-list").querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => { h.splice(+b.dataset.del, 1); store.set("gs_lab_hist", h); refreshHistoryCount(); openHistory(); }));
  if (!$("dlg-history").open) $("dlg-history").showModal();
}


/* ===================== READ A PASTED GOOGLE PROFILE ===================== */
// Free alternative to the Places API: the founder copies the whole profile page (Ctrl+A, Ctrl+C)
// and we read the details out of the text Google Maps puts on the clipboard.
function agoDays(s) {
  const m = s.match(/\b(\d+|a|an)\s+(minute|hour|day|week|month|year)s?\s+ago\b/i);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? +m[1] : 1;
  return Math.round(n * { minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 }[m[2].toLowerCase()]);
}
function parseProfile(text) {
  const L = text.split(/\r?\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out = {}, num = s => +String(s).replace(/,/g, "");
  const junk = /^(see photos|sponsored|select your dates|overview|reviews|about|directions|save|nearby|share|send to phone|book now|menu|updates|prices|photos|results|ad)\b|₹|^[A-Z][a-z]{2} \d{1,2}\b|^\d+$/i;
  // rating "4.7" then "(35,838)·5-star hotel", or "4.5(3,770)" on one line
  let ri = -1;
  for (let i = 0; i < L.length; i++) {
    const a = L[i].match(/^([1-5][.,]\d)\s*(?:\(([\d,]+)\))?\s*(?:·\s*(.*))?$/);
    if (!a) continue;
    const nx = (L[i + 1] || "").match(/^\(([\d,]+)\)\s*(?:·\s*(.*))?$/);
    if (!a[2] && !nx) continue;
    ri = i; out.rating = a[1].replace(",", ".");
    out.reviews = String(num(a[2] || nx[1]));
    let cat = (a[3] || (nx && nx[2]) || "").replace(/·.*$/, "").trim();
    if (!cat && L[i + 2] && L[i + 2].length < 40 && /·\s*$/.test(L[i + 2])) cat = L[i + 2].replace(/·\s*$/, "").trim();
    if (cat && !/₹|\$/.test(cat)) out.category = cat;
    break;
  }
  if (ri < 0) {
    const t = text.match(/\b([1-5][.,]\d)\s*\n?\s*([\d,]+) reviews\b/);
    if (t) { out.rating = t[1].replace(",", "."); out.reviews = String(num(t[2])); }
  }
  const rv = text.match(/\b([\d,]+) reviews\b/); if (rv && !out.reviews) out.reviews = String(num(rv[1]));
  // name: first real line above the rating
  const before = (ri > 0 ? L.slice(0, ri) : L.slice(0, 8)).filter(s => !junk.test(s) && /[A-Za-z]/.test(s));
  if (before.length) out.name = before[0];
  // address and area (Indian PIN code, else a line ending in a state/country)
  const addr = L.find(s => /\b\d{6}\b/.test(s) && s.includes(",")) || L.find(s => /,\s*(India|Maharashtra|Gujarat|Karnataka|Delhi)\b/.test(s));
  if (addr) {
    out.address = addr;
    const parts = addr.replace(/\s*\d{6}\s*$/, "").split(",").map(s => s.trim()).filter(Boolean);
    if (parts.length >= 3) out.area = parts.slice(-3, -1).join(", ");
    else if (parts.length) out.area = parts[0];
  }
  // phone
  if (L.some(s => /^(\+?91[\s-]?)?0?\d[\d\s-]{8,13}$/.test(s))) out.phone = true;
  // hours
  if (L.some(s => /^(open|closed|opens|closes)\b.*(·|\d\s?(am|pm)|24 hours)/i.test(s) || /^open 24 hours$/i.test(s))) out.hours = true;
  // website: a bare domain line, unless Google offers "Add website"
  if (!L.some(s => /^add website$/i.test(s))) {
    const w = L.find(s => /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(s) && !/google\.|gstatic|^[A-Z0-9]{4}\+/i.test(s));
    if (w) out.website = /^https?:/i.test(w) ? w : "https://" + w;
  } else out.website = "";
  // photos
  const ph = text.match(/(?:^|\n)[ \t]*([\d,]+)[ \t]+Photos\b/i); if (ph) out.photos = String(num(ph[1]));
  // claimed
  if (/claim this business|own this business\?/i.test(text)) out.claimed = "no";
  else if (/response from the owner|from the owner/i.test(text)) out.claimed = "yes";
  // owner posts: "From the owner" followed by a date within a few lines
  const fo = L.findIndex(s => /^from the owner$/i.test(s));
  if (fo >= 0) {
    for (const s of L.slice(fo + 1, fo + 12)) {
      const d = Date.parse(s.replace(/^updated\s+/i, ""));
      const ago = agoDays(s);
      const days = !isNaN(d) && /\d{4}/.test(s) ? (Date.now() - d) / 864e5 : ago;
      if (days != null) { out.posts = days <= 30; break; }
    }
  }
  // reviews shown: dates, latest review age, owner replies
  let shown = 0, replied = 0, latest = null;
  for (let i = 0; i < L.length; i++) {
    const s = L[i];
    if (/^response from the owner/i.test(s)) { replied++; continue; }
    if (/^(edited\s+)?(\d+|a|an)\s+(minute|hour|day|week|month|year)s?\s+ago$/i.test(s)) {
      shown++; const dd = agoDays(s); if (dd != null && (latest == null || dd < latest)) latest = dd;
    }
  }
  if (latest != null) out.recent = String(latest);
  if (shown >= 2) out.replies = replied / shown >= 0.6 ? "most" : replied > 0 ? "some" : "none";
  // booking / products
  if (L.some(s => /^(book( online| an appointment)?|appointments?|reserve( a table)?|order online|get quote|message)$/i.test(s))) out.booking = true;
  if (L.some(s => /^(products|services)$/i.test(s))) out.products = true;
  return out;
}
function normName(s) { return String(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9ऀ-ॿ ]+/g, " ").replace(/\s+/g, " ").trim(); }
const GENERIC = new Set(["dr", "the", "and", "clinic", "dental", "dentist", "care", "centre", "center", "hospital", "shop", "store", "studio", "salon", "pvt", "ltd", "in", "of", "mumbai", "west", "east", "best", "advanced", "services", "s"]);
// Does this line/text refer to the business? All distinctive words of its name must appear.
function mentions(text, name) {
  const t = " " + normName(text) + " ", n = normName(name);
  if (!n) return false;
  if (t.includes(" " + n + " ")) return true;
  const words = n.split(" ").filter(w => w.length > 2 && !GENERIC.has(w));
  return words.length > 0 && words.every(w => t.includes(" " + w + " "));
}
function parseSearch(text, name, website) {
  const L = text.split(/\r?\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const find = (re, from = 0) => { for (let i = from; i < L.length; i++) if (re.test(L[i])) return i; return -1; };
  const out = { competitors: [], inPack: false, packPos: 0, inWeb: false, ai: "" };
  // Map pack: "Places" ... "More places"; each place = name line followed by "4.9(3.3K) · Dental clinic"
  const ps = find(/^(places|businesses|map results)$/i), pe = ps >= 0 ? find(/^(more places|more businesses|map)$/i, ps + 1) : -1;
  if (ps >= 0) {
    const end = pe > 0 ? pe : Math.min(L.length, ps + 40);
    for (let i = ps + 1; i < end; i++) {
      const m = (L[i + 1] || "").match(/^([1-5][.,]\d)\s*\(([\d.,]+)\s*([kK])?\)/);
      if (!m) continue;
      const reviews = Math.round(parseFloat(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1));
      const p = { name: L[i].replace(/\s*\|.*$/, ""), rating: m[1].replace(",", "."), reviews };
      if (mentions(L[i], name)) { out.inPack = true; out.packPos = out.packPos || out.competitors.length + 1; }
      else out.competitors.push(p);
    }
  }
  // AI Overview: from its heading to "Show more"/"Web results"
  const as = find(/^ai overview$/i);
  if (as >= 0) {
    let ae = find(/^(show more|web results|people also ask)$/i, as + 1); if (ae < 0) ae = Math.min(L.length, as + 40);
    out.ai = mentions(L.slice(as + 1, ae).join(" "), name) ? "yes" : "no";
  } else out.ai = "noai";
  // Organic results: their name or their website's domain anywhere after the map pack
  const host = (website || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "").toLowerCase();
  const ws = find(/^(web results|search results)$/i, Math.max(0, pe));
  const web = L.slice(ws >= 0 ? ws : 0, (find(/^(people also search for|page navigation|footer links)$/i) + 1 || L.length + 1) - 1);
  out.inWeb = web.some(s => (host && s.toLowerCase().includes(host)) || /^https?:\/\//i.test(s) === false && mentions(s, name) && s.length < 120);
  out.found = ps >= 0 || as >= 0 || ws >= 0;
  return out;
}
function useSearchPaste(text) {
  const msg = $("find-msg");
  if (!text || text.trim().length < 40) return;
  const name = $(F.name).value.trim();
  if (!name) { msg.className = "note err"; msg.textContent = "Paste their Google Maps profile first, so we know which business to look for in the search."; return; }
  const r = parseSearch(text, name, $(F.website).value);
  if (!r.found) { msg.className = "note err"; msg.textContent = "That doesn't look like a Google search results page. Use Open Google search ↗, then Ctrl+A, Ctrl+C and paste again."; return; }
  const rank = r.inPack ? (r.packPos <= 3 ? "top3" : "page1") : r.inWeb ? "page1" : "none";
  meta = { ...meta, searchQuery: searchQuery(), competitors: r.competitors.slice(0, 3) };
  $(F.rank).value = rank; $(F.rank).classList.add("auto");
  $(F.ai).value = r.ai; $(F.ai).classList.add("auto");
  if (meta.unsure) meta.unsure = meta.unsure.filter(k => k !== "rank" && k !== "ai");
  render();
  msg.className = "note ok";
  msg.innerHTML = `Search read: ${rank === "top3" ? "<b>in the top 3 map results</b>" : rank === "page1" ? "<b>on page 1</b>, not in the top 3 map results" : "<b>not on page 1</b>"}; ` +
    (r.ai === "yes" ? "Google's AI Overview <b>recommends them</b>." : r.ai === "no" ? "Google's AI Overview <b>recommends others</b>." : "no AI Overview on this search.") +
    (r.competitors.length ? ` Top rivals: ${r.competitors.slice(0, 3).map(c => esc(c.name)).join(", ")}.` : "");
  $("report").scrollIntoView({ behavior: "smooth", block: "start" });
}
function usePaste(text) {
  const msg = $("find-msg");
  if (!text || text.trim().length < 40) return;
  const got = parseProfile(text);
  if (!got.name && !got.rating) {
    msg.className = "note err";
    msg.textContent = "Couldn't find a Google profile in that text. Open their profile on Google Maps (the panel with their name and star rating), press Ctrl+A then Ctrl+C, and paste again.";
    return;
  }
  const st = {}, auto = [];
  for (const k of Object.keys(F)) if (k in got && got[k] !== undefined) { st[k] = got[k]; if (got[k] !== "" && got[k] !== false) auto.push(k); }
  // keep anything already typed by hand for keys the paste didn't find
  const cur = readState();
  for (const k of Object.keys(F)) if (!(k in st)) st[k] = cur[k];
  const unsure = ["phone", "hours", "photos", "desc", "posts", "products", "booking", "freshphotos"].filter(k => !(k in got));
  meta = { ...meta, unsure, address: got.address || meta.address, auditedAt: new Date().toISOString(),
           mapsUrl: meta.mapsUrl || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((got.name || "") + " " + (got.area || "")) };
  applyState(st, auto);
  const missing = ["phone", "hours", "website", "photos", "recent", "replies" ].filter(k => !(k in got));
  msg.className = "note ok";
  msg.innerHTML = `Read <b>${auto.length}</b> details from the profile. The report is ready below.` + (got.website === "" ? " They have no website on their profile." : "") +
    (missing.length ? ` Not on the copied page: ${missing.map(k => ({ phone: "phone", hours: "hours", website: "website", photos: "photo count", recent: "latest review date", replies: "owner replies" })[k]).join(", ")}. Check those in step 3 if they matter.` : "");
  if (st.website && store.get("gs_lab_key", "")) runPSI();
  $("report").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ============================ WIRING ============================ */
function wire() {
  for (const id of Object.values(F)) {
    const el = $(id);
    el.addEventListener(el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input", () => {
      (el.type === "checkbox" ? el.closest("label") : el).classList.remove("auto");
      const k = Object.keys(F).find(x => F[x] === id);
      if (meta.unsure) meta.unsure = meta.unsure.filter(x => x !== k); // checked by hand now
      render();
    });
  }
  $("find-form").addEventListener("submit", e => { e.preventDefault(); search($("find-q").value); });
  $("paste-in").addEventListener("paste", e => {
    const t = (e.clipboardData || window.clipboardData).getData("text");
    if (t) { e.preventDefault(); $("paste-in").value = t; lastPaste = t; usePaste(t); }
  });
  let lastPaste = "";
  $("paste-search").addEventListener("paste", e => {
    const t = (e.clipboardData || window.clipboardData).getData("text");
    if (t) { e.preventDefault(); $("paste-search").value = t; useSearchPaste(t); }
  });
  $("paste-search").addEventListener("change", () => useSearchPaste($("paste-search").value));
  $("open-search").addEventListener("click", e => {
    e.preventDefault();
    const q = searchQuery();
    const msg = $("find-msg");
    if (q === "their service + area") { msg.className = "note err"; msg.textContent = "Paste their Google Maps profile first, so we know their service and area."; return; }
    window.open("https://www.google.com/search?q=" + encodeURIComponent(q), "_blank", "noopener");
    $("paste-search").focus();
  });
  $("paste-in").addEventListener("change", () => { const v = $("paste-in").value; if (v !== lastPaste) { lastPaste = v; usePaste(v); } });
  $("psi-btn").addEventListener("click", runPSI);
  let lastTested = "";
  $(F.website).addEventListener("change", () => {
    const u = $(F.website).value.trim();
    if (u && u !== lastTested && /\./.test(u) && store.get("gs_lab_key", "")) { lastTested = u; runPSI(); }
  });
  $("btn-report").addEventListener("click", () => $("report").scrollIntoView({ behavior: "smooth", block: "start" }));
  $("btn-print").addEventListener("click", () => { renderReport(); window.print(); });
  $("btn-copy").addEventListener("click", async () => {
    const t = pitchText();
    try { await navigator.clipboard.writeText(t); $("btn-copy").textContent = "Copied ✓"; }
    catch (e) { prompt("Copy this message:", t); }
    setTimeout(() => $("btn-copy").textContent = "Copy WhatsApp message", 2000);
  });
  $("btn-save").addEventListener("click", saveAudit);
  $("btn-history").addEventListener("click", openHistory);
  $("btn-new").addEventListener("click", () => {
    meta = { placeId: "", address: "", mapsUrl: "", auditedAt: "" };
    const blank = {}; for (const k of Object.keys(F)) blank[k] = $(F[k]).type === "checkbox" ? false : "";
    applyState(blank); $("find-q").value = ""; $("paste-in").value = ""; $("paste-search").value = ""; $("find-msg").textContent = ""; $("psi-msg").textContent = ""; $("find-results").innerHTML = "";
    $("save-msg").textContent = ""; $("find-q").focus(); window.scrollTo({ top: 0 });
  });
  $("btn-lock").addEventListener("click", () => { try { sessionStorage.removeItem("gs_lab"); localStorage.removeItem("gs_lab"); } catch (e) {} location.reload(); });
  $("btn-settings").addEventListener("click", () => { $("set-key").value = store.get("gs_lab_key", ""); $("set-places").checked = store.get("gs_lab_places", false); $("set-msg").textContent = ""; $("dlg-settings").showModal(); });
  $("set-save").addEventListener("click", () => {
    const k = $("set-key").value.trim();
    if (k) store.set("gs_lab_key", k); else store.del("gs_lab_key");
    store.set("gs_lab_places", $("set-places").checked);
    $("set-msg").className = "note ok"; $("set-msg").textContent = k ? "Saved in this browser. Reload the page if you changed an existing key." : "Key removed.";
    mapsReady = null;
  });
}

/* Start-up runs last, once every function and variable above exists
   (running it earlier crashed the app for anyone already signed in). */
if (unlocked()) showApp();
else {
  if (!CFG.passHash) { $("gate-msg").textContent = "No password has been set yet. Run set_dashboard_password.py on the founder's PC."; $("gate-form").querySelector("button").disabled = true; }
  $("gate-pass").focus();
}
})();
