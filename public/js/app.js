// أثر وحضارة — واجهة الموسوعة (Cloudflare Pages)
"use strict";
const TYPES = {
  civilization: { label: "الحضارات", sym: "🏛️" },
  site: { label: "الآثار والمدن", sym: "🏺" },
  figure: { label: "العلماء", sym: "✦" },
  secret: { label: "أسرار التاريخ", sym: "🔑" },
  manuscript: { label: "المخطوطات والكتب", sym: "📜" },
  map: { label: "الخرائط التاريخية", sym: "🗺️" },
};
const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
let ENTRIES = null;
let BOOT = null;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const favs = () => { try { return JSON.parse(localStorage.getItem("athar_favs") || "[]"); } catch { return []; } };
const isFav = (slug) => favs().includes(slug);
function updateFavCount() { const el = $("#favCount"); if (el) el.textContent = favs().length; }
let toastTimer;
function toast(text) {
  const el = $("#toast"); if (!el) return;
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
window.toast = toast;
function toggleFav(slug) {
  const f = favs(); const i = f.indexOf(slug);
  if (i >= 0) f.splice(i, 1); else f.push(slug);
  localStorage.setItem("athar_favs", JSON.stringify(f));
  updateFavCount();
  render();
}
window.toggleFav = toggleFav;

async function api(path, opts) {
  const r = await fetch(path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ("خطأ " + r.status));
  return data;
}
async function loadAll() {
  if (ENTRIES) return;
  const [boot, list] = await Promise.all([api("/api/bootstrap"), api("/api/entries?limit=500")]);
  BOOT = boot; ENTRIES = list.entries;
  $("#statsBar").innerHTML =
    `<b>${BOOT.total}</b> مقالاً موثقاً · ` +
    Object.keys(TYPES).map((t) => `${TYPES[t].label}: <b>${BOOT.counts[t] || 0}</b>`).join(" · ");
}
function imgHtml(e, cls = "") {
  if (e.image_url) return `<img class="${cls}" src="${esc(e.image_url)}" alt="${esc(e.title)}" loading="lazy" onerror="this.outerHTML=window.__deco">`;
  return decoHtml(e);
}
function decoHtml(e) {
  return `<div class="deco"><div><span class="sym">${TYPES[e.type]?.sym || "۞"}</span><span class="deco-title">${esc(e.title)}</span></div></div>`;
}
window.__deco = `<div class="deco"><div><span class="sym">۞</span></div></div>`;

const CERT_CLASS = { "مؤكد": "cert-sure", "مرجّح": "cert-probable", "محل خلاف": "cert-disputed", "أسطورة ورواية": "cert-legend" };
function card(e) {
  const meta = [TYPES[e.type]?.label || e.type, e.region, e.period].filter(Boolean).join(" · ");
  const saved = isFav(e.slug);
  return `<article class="card">
    <a href="#/entry/${esc(e.slug)}">${imgHtml(e)}</a>
    <div class="card-body">
      <div class="card-meta">${TYPES[e.type]?.sym || "۞"} ${esc(meta)}</div>
      <h3><a href="#/entry/${esc(e.slug)}">${esc(e.title)}</a></h3>
      <p>${esc(e.summary)}</p>
      <div class="card-foot">
        ${e.certainty ? `<span class="cert-badge ${CERT_CLASS[e.certainty] || ""}">${esc(e.certainty)}</span>` : "<span></span>"}
        <button class="save-btn ${saved ? "on" : ""}" onclick="toggleFav('${esc(e.slug)}')">${saved ? "★ محفوظ" : "☆ حفظ"}</button>
      </div>
    </div></article>`;
}
const grid = (list) => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="muted">لا نتائج.</p>`;

function dailyPick(type) {
  const list = ENTRIES.filter((e) => e.type === type);
  if (!list.length) return null;
  const day = Math.floor(Date.now() / 86400000);
  return list[day % list.length];
}

function viewHome() {
  const fig = dailyPick("figure"), sec = dailyPick("secret");
  const featured = ENTRIES.filter((e) => e.featured).slice(0, 12);
  app.innerHTML = `
    ${grid(featured.length ? featured : ENTRIES.slice(0, 12))}
    <h2 class="section-title">مختارات اليوم</h2>
    <div class="daily">
      <div class="panel"><h3>✦ شخصية اليوم</h3>
        ${fig ? `<h2><a href="#/entry/${esc(fig.slug)}">${esc(fig.title)}</a></h2><p>${esc(fig.summary)}</p><p class="muted">${esc(fig.period)} · ${esc(fig.region)}</p>` : ""}
      </div>
      <div class="panel"><h3>🔑 سرّ اليوم</h3>
        ${sec ? `<h2><a href="#/entry/${esc(sec.slug)}">${esc(sec.title)}</a></h2><p>${esc(sec.summary)}</p><p class="muted">درجة اليقين: ${esc(sec.certainty)}</p>` : ""}
      </div>
    </div>
    <h2 class="section-title">أقسام الموسوعة</h2>
    <div class="type-tiles">
      ${Object.keys(TYPES).map((t) => `<a class="tile" href="#/type/${t}"><span class="sym">${TYPES[t].sym}</span><b>${BOOT.counts[t] || 0}</b>${TYPES[t].label}</a>`).join("")}
    </div>
    <h2 class="section-title">استكشف أيضاً</h2>
    <div class="type-tiles">
      <a class="tile" href="#/map"><span class="sym">🗺️</span>الخريطة التفاعلية</a>
      <a class="tile" href="#/timeline"><span class="sym">↦</span>الخط الزمني</a>
      <a class="tile" href="#/quiz"><span class="sym">✓</span>اختبار المعلومات</a>
      <a class="tile" href="#/kids"><span class="sym">☀</span>ركن الصغار</a>
    </div>`;
}

function viewType(type) {
  const list = ENTRIES.filter((e) => e.type === type);
  const regions = [...new Set(list.map((e) => e.region).filter(Boolean))].sort();
  app.innerHTML = `<h2 class="section-title">${TYPES[type]?.sym || ""} ${TYPES[type]?.label || type} (${list.length})</h2>
    <div class="filters"><label>المنطقة:
      <select id="regionSel"><option value="">الكل</option>${regions.map((r) => `<option>${esc(r)}</option>`).join("")}</select></label></div>
    <div id="typeGrid">${grid(list)}</div>`;
  $("#regionSel").addEventListener("change", (ev) => {
    const v = ev.target.value;
    $("#typeGrid").innerHTML = grid(v ? list.filter((e) => e.region === v) : list);
  });
}

function sourcesHtml(e) {
  const lines = String(e.sources || "").split("\n").filter(Boolean);
  return `<div class="sources"><h3>المراجع والمصادر</h3><ul>${lines.map((line) => {
    const [label, url] = line.split("|").map((s) => (s || "").trim());
    return url ? `<li>${esc(label)} — <a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a></li>` : `<li>${esc(line)}</li>`;
  }).join("")}</ul></div>`;
}
function imageCredit(e) {
  const line = String(e.sources || "").split("\n").find((l) => l.includes("مصدر الصورة"));
  return line ? line.split("|")[0].trim() : "";
}

async function viewEntry(slug) {
  app.innerHTML = `<p class="loading">جارٍ تحميل المقال…</p>`;
  let data;
  try { data = await api("/api/entries/" + encodeURIComponent(slug)); }
  catch (err) { app.innerHTML = `<div class="error-box">${esc(err.message)}</div>`; return; }
  const e = data.entry;
  const credit = imageCredit(e);
  app.innerHTML = `<article class="article">
    <p class="muted"><a href="#/type/${esc(e.type)}">${TYPES[e.type]?.label || e.type}</a> · ${esc(e.region)}</p>
    <h1>${esc(e.title)}</h1>
    <div class="subtitle">${esc(e.subtitle)}</div>
    <figure>
      ${e.image_url
        ? `<img src="${esc(e.image_url)}" alt="${esc(e.title)}" onerror="this.parentElement.innerHTML='<div class=deco-big><div><span class=sym>۞</span></div></div>'">
           ${credit ? `<figcaption>${esc(credit)}</figcaption>` : ""}`
        : `<div class="deco-big"><div><span class="sym">${TYPES[e.type]?.sym || "۞"}</span><div>${esc(e.title)}</div>
           <small class="muted">بطاقة زخرفية — لا صورة موثقة المصدر لهذا الموضوع</small></div></div>`}
    </figure>
    <table class="info-table">
      <tr><th>الفترة</th><td>${esc(e.period)}</td></tr>
      <tr><th>العصر</th><td>${esc(e.era)}</td></tr>
      <tr><th>المنطقة</th><td>${esc(e.region)}</td></tr>
      <tr><th>درجة اليقين</th><td>${esc(e.certainty)}</td></tr>
      <tr><th>آخر تحديث</th><td>${esc(e.updated_at)}</td></tr>
      <tr><th>المشاهدات</th><td>${e.views}</td></tr>
    </table>
    <div class="actions-row">
      <button class="btn-ghost btn" onclick="toggleFav('${esc(e.slug)}')">${isFav(e.slug) ? "★ في المفضلة" : "☆ أضف للمفضلة"}</button>
      <button class="btn-ghost btn" id="speakBtn">🔊 استمع للمقال</button>
      <button class="btn-ghost btn" id="shareBtn">مشاركة</button>
      ${e.lat != null && e.lng != null ? `<a class="btn btn-ghost" href="#/map">📍 موقعه على الخريطة</a>` : ""}
    </div>
    <p><strong>${esc(e.summary)}</strong></p>
    <div class="body">${esc(e.body)}</div>
    ${e.highlights ? `<div class="highlights"><h3>نقاط بارزة</h3><ul>${e.highlights.split("؛").map((h) => `<li>${esc(h.trim())}</li>`).join("")}</ul></div>` : ""}
    ${sourcesHtml(e)}
    ${data.related?.length ? `<h2 class="section-title">مقالات ذات صلة</h2>${grid(data.related.map((r) => ({ ...r, certainty: r.certainty || "", period: r.period || "" })))}` : ""}
  </article>
  <section class="comments">
    <h2 class="section-title">التعليقات</h2>
    <div id="commentsList"><p class="muted">جارٍ تحميل التعليقات…</p></div>
    <form class="stack" id="commentForm">
      <label>اسمك<input name="name" required maxlength="60" placeholder="الاسم"></label>
      <label>تعليقك<textarea name="body" required maxlength="1000" rows="3" placeholder="اكتب تعليقاً محترماً…"></textarea></label>
      <button type="submit">نشر التعليق</button>
      <p class="muted" id="commentMsg"></p>
    </form>
  </section>`;
  window.scrollTo(0, 0);

  $("#speakBtn").addEventListener("click", () => {
    if (!("speechSynthesis" in window)) { alert("المتصفح لا يدعم القراءة الصوتية"); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`${e.title}. ${e.summary}. ${e.body}`);
    u.lang = "ar-SA"; u.rate = 0.95;
    speechSynthesis.speak(u);
  });
  $("#shareBtn").addEventListener("click", async () => {
    const shareData = { title: e.title + " — أثر وحضارة", text: e.summary, url: location.href };
    if (navigator.share) { try { await navigator.share(shareData); } catch {} }
    else { await navigator.clipboard.writeText(location.href); alert("نُسخ رابط المقال"); }
  });

  async function loadComments() {
    try {
      const d = await api("/api/comments?slug=" + encodeURIComponent(slug));
      $("#commentsList").innerHTML = d.comments.length
        ? d.comments.map((c) => `<div class="comment"><b>${esc(c.name)}</b> <time>${esc(c.created_at)}</time><p>${esc(c.body)}</p></div>`).join("")
        : `<p class="muted">لا تعليقات بعد. كن أول من يعلّق.</p>`;
    } catch (err) { $("#commentsList").innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
  }
  loadComments();
  $("#commentForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    try {
      await api("/api/comments", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, name: fd.get("name"), body: fd.get("body") }) });
      ev.target.reset(); $("#commentMsg").textContent = "نُشر تعليقك ✓";
      loadComments();
    } catch (err) { $("#commentMsg").textContent = err.message; }
  });
}

function viewSearch(q) {
  const needle = q.trim();
  const list = ENTRIES.filter((e) => [e.title, e.subtitle, e.summary, e.body, e.tags, e.region, e.era].join(" ").includes(needle));
  app.innerHTML = `<h2 class="section-title">نتائج البحث عن «${esc(q)}» (${list.length})</h2>${grid(list)}`;
}

function viewMap() {
  app.innerHTML = `<h2 class="section-title">◎ الخريطة التفاعلية</h2>
    <p class="muted">كل مقالات الموسوعة بإحداثياتها (${ENTRIES.filter((e) => e.lat != null).length} موقعاً). اضغط على أي علامة لفتح المقال.</p>
    <div id="map"></div>`;
  const map = L.map("map").setView([28, 20], 3);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  for (const e of ENTRIES) {
    if (e.lat == null || e.lng == null) continue;
    L.marker([e.lat, e.lng]).addTo(map)
      .bindPopup(`<b>${esc(e.title)}</b><br>${esc(e.subtitle)}<br><a href="#/entry/${esc(e.slug)}">اقرأ المقال</a>`);
  }
}

function yearOf(e) {
  const m = String(e.period || "").match(/(\d{3,4})\s*(ق\.م)?/);
  if (!m) return 9999;
  const y = Number(m[1]);
  return m[2] ? -y : y;
}
function viewTimeline() {
  const list = [...ENTRIES].sort((a, b) => yearOf(a) - yearOf(b));
  app.innerHTML = `<h2 class="section-title">↦ الخط الزمني</h2>
    <div class="timeline">${list.map((e) => `
      <div class="t-item"><span class="period">${esc(e.period)}</span> —
      <a href="#/entry/${esc(e.slug)}"><strong>${esc(e.title)}</strong></a>
      <span class="muted">(${TYPES[e.type]?.label} · ${esc(e.region)})</span>
      <div class="muted">${esc(e.summary)}</div></div>`).join("")}
    </div>`;
}

const GLOSSARY = [
  ["التراث العالمي", "مواقع تسجّلها اليونسكو لقيمتها الاستثنائية للإنسانية، ويُلزم تسجيلها الدولة بحمايتها."],
  ["الأثر", "كل ما خلّفه الإنسان من مبانٍ وأدوات ونقوش ومخطوطات يدل على حضارة سابقة."],
  ["المخطوطة", "كتاب مكتوب بخط اليد قبل عصر الطباعة، وتُحفظ نسخها في المكتبات والمتاحف."],
  ["الخط المسند", "خط عربي جنوبي قديم استُعمل في ممالك اليمن مثل سبأ وحمير."],
  ["الكسوة / المحمل", "المحمل قافلة الحج الرسمية التي كانت تحمل كسوة الكعبة من مصر والشام إلى مكة."],
  ["الوقف", "حبس مال أو عقار على منفعة عامة كالمساجد والمدارس والمكتبات، وكان عماد العمران الإسلامي."],
  ["البيمارستان", "المستشفى في الحضارة الإسلامية، وكان يقدّم العلاج والتعليم الطبي مجاناً غالباً."],
  ["الأسطرلاب", "أداة فلكية لقياس ارتفاع النجوم والشمس وتحديد الوقت والاتجاهات."],
  ["الزليج", "فسيفساء خزفية ملوّنة تشتهر بها العمارة المغربية والأندلسية."],
  ["المقرنصات", "زخرفة معمارية إسلامية على شكل خلايا متدرجة في القباب والمداخل."],
  ["الديوان", "سجل أو إدارة حكومية في الدولة الإسلامية، مثل ديوان الجند وديوان الخراج."],
  ["الخراج", "ضريبة على الأرض الزراعية في الدولة الإسلامية."],
  ["الحسبة", "نظام مراقبة الأسواق والمهن والأسعار والغش في المدن الإسلامية."],
  ["الطلسم / التعمية", "التعمية هي علم إخفاء الرسائل بالشفرات، وطوّر الكندي تحليل تردد الحروف لفكّها."],
  ["درجة اليقين", "تصنيف الموسوعة لكل مقال: مؤكد، مرجّح، محل خلاف، أو أسطورة ورواية."],
];
function viewGlossary() {
  app.innerHTML = `<h2 class="section-title">✒ معجم المصطلحات</h2>
    <dl class="glossary">${GLOSSARY.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join("")}</dl>`;
}

function viewKids() {
  const picks = ENTRIES.filter((e) => ["site", "secret", "figure"].includes(e.type)).slice(0, 24);
  app.innerHTML = `<h2 class="section-title">☀ ركن الصغار</h2>
    <p>مرحباً يا بطل! اكتشف مدناً قديمة وعلماء عظماء وأسراراً مدهشة، واضغط على أي بطاقة لتقرأ الحكاية كاملة.</p>
    <div class="grid">${picks.map((e) => `
      <article class="card kids-card"><a href="#/entry/${esc(e.slug)}">${imgHtml(e)}</a>
      <div class="card-body"><h3><a href="#/entry/${esc(e.slug)}">${esc(e.title)}</a></h3>
      <p>${esc(e.summary)}</p>
      <div class="meta"><span class="chip">هل تعلم؟ ${esc((e.highlights || "").split("؛")[0] || "")}</span></div>
      </div></article>`).join("")}</div>`;
}

let quiz = null;
function newQuiz() {
  const pool = ENTRIES.filter((e) => e.region);
  const regions = [...new Set(pool.map((e) => e.region))];
  const qs = [];
  const used = new Set();
  while (qs.length < 10) {
    const e = pool[Math.floor(Math.random() * pool.length)];
    if (used.has(e.slug)) continue;
    used.add(e.slug);
    const wrong = regions.filter((r) => r !== e.region).sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [...wrong, e.region].sort(() => Math.random() - 0.5);
    qs.push({ q: `في أي منطقة يرتبط «${e.title}»؟`, options, answer: e.region, slug: e.slug });
  }
  quiz = { qs, i: 0, score: 0 };
}
function viewQuiz() {
  if (!quiz) newQuiz();
  const { qs, i, score } = quiz;
  if (i >= qs.length) {
    app.innerHTML = `<div class="quiz-box"><h2>انتهى الاختبار ✓</h2>
      <p>نتيجتك: <strong>${score} / ${qs.length}</strong></p>
      <button onclick="window.__restartQuiz()">اختبار جديد</button></div>`;
    return;
  }
  const q = qs[i];
  app.innerHTML = `<div class="quiz-box">
    <p class="muted">السؤال ${i + 1} من ${qs.length} · النقاط: ${score}</p>
    <h2>${esc(q.q)}</h2>
    ${q.options.map((o) => `<button class="quiz-opt" data-opt="${esc(o)}">${esc(o)}</button>`).join("")}
    <p id="quizMsg"></p></div>`;
  app.querySelectorAll(".quiz-opt").forEach((btn) => btn.addEventListener("click", () => {
    const ok = btn.dataset.opt === q.answer;
    btn.classList.add(ok ? "correct" : "wrong");
    if (ok) quiz.score++;
    $("#quizMsg").innerHTML = (ok ? "أحسنت ✓ " : `الجواب الصحيح: ${esc(q.answer)} `) +
      `<a href="#/entry/${esc(q.slug)}">اقرأ المقال</a> · <button onclick="window.__nextQuiz()">التالي</button>`;
    app.querySelectorAll(".quiz-opt").forEach((b) => (b.disabled = true));
  }));
}
window.__nextQuiz = () => { quiz.i++; viewQuiz(); };
window.__restartQuiz = () => { quiz = null; viewQuiz(); };

function viewFavorites() {
  const list = ENTRIES.filter((e) => isFav(e.slug));
  app.innerHTML = `<h2 class="section-title">★ المفضلة (${list.length})</h2>` +
    (list.length ? grid(list) : `<p class="muted">لا مقالات في المفضلة بعد. اضغط «أضف للمفضلة» على أي مقال.</p>`);
}

async function render() {
  try { await loadAll(); }
  catch (err) {
    app.innerHTML = `<div class="error-box">تعذّر تحميل الموسوعة: ${esc(err.message)}<br>
      <small>إذا كنت تنشر لأول مرة، تأكد من ربط قاعدة D1 وتشغيل migrations كما في README.</small></div>`;
    return;
  }
  const hash = location.hash || "#/";
  const [, page, arg] = hash.split("/");
  if (page === "type") viewType(arg);
  else if (page === "entry") viewEntry(arg);
  else if (page === "search") viewSearch(decodeURIComponent(arg || ""));
  else if (page === "map") viewMap();
  else if (page === "timeline") viewTimeline();
  else if (page === "quiz") viewQuiz();
  else if (page === "glossary") viewGlossary();
  else if (page === "kids") viewKids();
  else if (page === "favorites") viewFavorites();
  else viewHome();
  const navKey = page === "type" ? "type/" + arg : (page || "home");
  document.querySelectorAll(".section-nav a").forEach((a) =>
    a.classList.toggle("active", a.dataset.nav === navKey || (navKey === "" && a.dataset.nav === "home")));
  updateFavCount();
}

$("#searchForm").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const q = $("#searchInput").value.trim();
  if (q) location.hash = "#/search/" + encodeURIComponent(q);
});
let searchTimer;
$("#searchInput").addEventListener("input", (ev) => {
  clearTimeout(searchTimer);
  const q = ev.target.value.trim();
  if (q.length >= 2) searchTimer = setTimeout(() => { location.hash = "#/search/" + encodeURIComponent(q); }, 450);
});
$("#searchBtn").addEventListener("click", () => {
  const panel = $("#searchPanel");
  panel.hidden = !panel.hidden;
  if (!panel.hidden) $("#searchInput").focus();
});
$("#shareSiteBtn").addEventListener("click", async () => {
  const url = location.origin + location.pathname;
  const shareData = { title: "أثر وحضارة – موسوعة التاريخ العربي والإسلامي", text: "موسوعة عربية موثقة: حضارات وآثار وعلماء وأسرار ومخطوطات وخرائط.", url };
  if (navigator.share) { try { await navigator.share(shareData); } catch {} }
  else {
    try { await navigator.clipboard.writeText(url); toast("نُسخ الرابط ✓"); }
    catch { toast(url); }
  }
});
function applyThemeLabel() {
  const light = document.documentElement.dataset.theme === "light";
  $("#themeIco").textContent = light ? "🌙" : "☀️";
  $("#themeLabel").textContent = light ? "ليلي" : "نهاري";
}
const savedTheme = localStorage.getItem("athar_theme");
if (savedTheme) document.documentElement.dataset.theme = savedTheme;
applyThemeLabel();
$("#themeBtn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("athar_theme", next);
  applyThemeLabel();
});
updateFavCount();
window.addEventListener("hashchange", render);
render();
