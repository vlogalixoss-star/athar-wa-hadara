// أثر وحضارة — لوحة الإدارة
"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let entries = [];
let editingSlug = null;
const FIELDS = ["title","slug","type","status","subtitle","region","period","era","certainty","tags","lat","lng","image_url","summary","body","highlights","sources"];

async function api(path, opts = {}) {
  const r = await fetch(path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || ("خطأ " + r.status));
  return data;
}
const msg = (t) => { $("#adminMsg").textContent = t; };

async function checkLogin() {
  try {
    await api("/api/admin/me");
    $("#loginBox").hidden = true;
    $("#adminBox").hidden = false;
    $("#logoutBtn").hidden = false;
    await loadAll();
  } catch { /* ابقَ في شاشة الدخول */ }
}
$("#loginForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try {
    await api("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: $("#password").value }) });
    $("#loginMsg").textContent = "";
    checkLogin();
  } catch (err) { $("#loginMsg").textContent = err.message; }
});
$("#logoutBtn").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" }).catch(() => {});
  location.reload();
});

async function loadAll() {
  const [list, stats, comments, media] = await Promise.all([
    api("/api/admin/entries"), api("/api/admin/stats"),
    api("/api/admin/comments"), api("/api/admin/media").catch((e) => ({ media: [], error: e.message })),
  ]);
  entries = list.entries;
  $("#statsBox").innerHTML =
    `المقالات: <b>${stats.entries}</b> · المشاهدات: <b>${stats.views}</b> · التعليقات: <b>${stats.comments}</b>` +
    (stats.top?.length ? `<br><small>الأكثر قراءة: ${stats.top.slice(0, 5).map((t) => `${esc(t.title)} (${t.views})`).join(" · ")}</small>` : "");
  renderList();
  $("#commentList").innerHTML = comments.comments.length
    ? comments.comments.map((c) => `<div class="comment"><b>${esc(c.name)}</b>
        <span class="muted">على ${esc(c.entry_slug)}</span><p>${esc(c.body)}</p>
        <button class="fav-btn" onclick="window.__delComment(${c.id})">حذف التعليق</button></div>`).join("")
    : `<p class="muted">لا تعليقات.</p>`;
  $("#mediaList").innerHTML = media.error ? esc(media.error)
    : media.media.length
      ? media.media.map((m) => `<div><a href="${esc(m.url)}" target="_blank">${esc(m.key)}</a>
          <button class="fav-btn" onclick="window.__useMedia('${esc(m.url)}')">استعملها في المقال</button></div>`).join("")
      : "لا صور مرفوعة بعد.";
}
window.__delComment = async (id) => { await api("/api/admin/comments/" + id, { method: "DELETE" }); loadAll(); };
window.__useMedia = (url) => { $("#f_image_url").value = url; msg("وُضع رابط الصورة في نموذج المقال — احفظ المقال لتثبيتها."); };

function renderList() {
  const q = $("#adminSearch").value.trim();
  const list = entries.filter((e) => !q || (e.title + e.slug + e.region).includes(q));
  $("#entryList").innerHTML = list.map((e) =>
    `<div class="entry-row" onclick="window.__edit('${esc(e.slug)}')">
       <span>${esc(e.title)} <small class="muted">(${esc(e.type)}${e.status !== "published" ? " · " + esc(e.status) : ""})</small></span>
       <span class="muted">${e.views} 👁</span></div>`).join("") || `<p class="muted">لا نتائج.</p>`;
}
$("#adminSearch").addEventListener("input", renderList);

window.__edit = (slug) => {
  const e = entries.find((x) => x.slug === slug);
  if (!e) return;
  editingSlug = slug;
  $("#formTitle").textContent = "تعديل: " + e.title;
  for (const f of FIELDS) $("#f_" + f).value = e[f] ?? "";
  $("#f_featured").checked = !!e.featured;
  $("#deleteBtn").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
};
$("#newBtn").addEventListener("click", () => {
  editingSlug = null;
  $("#formTitle").textContent = "مقال جديد";
  for (const f of FIELDS) $("#f_" + f).value = "";
  $("#f_type").value = "site"; $("#f_status").value = "published"; $("#f_certainty").value = "مؤكد";
  $("#f_featured").checked = false;
  $("#deleteBtn").hidden = true;
});

$("#entryForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const payload = {};
  for (const f of FIELDS) payload[f] = $("#f_" + f).value;
  payload.lat = payload.lat === "" ? null : Number(payload.lat);
  payload.lng = payload.lng === "" ? null : Number(payload.lng);
  payload.featured = $("#f_featured").checked ? 1 : 0;
  try {
    if (editingSlug) {
      await api("/api/admin/entries/" + encodeURIComponent(editingSlug),
        { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      msg("حُفظ التعديل ✓");
    } else {
      await api("/api/admin/entries",
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      msg("أُضيف المقال ✓");
    }
    editingSlug = payload.slug;
    await loadAll();
  } catch (err) { msg("خطأ: " + err.message); }
});
$("#deleteBtn").addEventListener("click", async () => {
  if (!editingSlug || !confirm("حذف هذا المقال نهائياً مع تعليقاته؟")) return;
  try {
    await api("/api/admin/entries/" + encodeURIComponent(editingSlug), { method: "DELETE" });
    msg("حُذف المقال ✓"); editingSlug = null; $("#newBtn").click();
    await loadAll();
  } catch (err) { msg("خطأ: " + err.message); }
});

$("#importFile").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const r = await api("/api/admin/import", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(data) });
    msg(`استُوردت ${r.imported} مقالة ✓`);
    await loadAll();
  } catch (err) { msg("خطأ في الاستيراد: " + err.message); }
  ev.target.value = "";
});
$("#mediaFile").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const form = new FormData();
  form.append("file", file);
  try {
    const r = await api("/api/admin/media", { method: "POST", body: form });
    $("#f_image_url").value = r.url;
    msg("رُفعت الصورة ✓ رابطها: " + r.url + " (وُضع في نموذج المقال)");
    await loadAll();
  } catch (err) { msg("خطأ في الرفع: " + err.message); }
  ev.target.value = "";
});

checkLogin();
