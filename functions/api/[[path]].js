// أثر وحضارة — API على Cloudflare Pages Functions + D1 + R2
// كل مسارات /api/admin/* محمية في الخادم بكلمة مرور من متغير سري ADMIN_PASSWORD
// وجلسة موقعة بـ SESSION_SECRET. لا توجد أي كلمة مرور في الكود.

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
const ENTRY_COLS = ["slug","type","title","subtitle","summary","body","highlights","sources","certainty","era","period","region","lat","lng","tags","image_key","image_url","featured","status","views","updated_at"];
const TYPES = ["civilization","site","figure","secret","manuscript","map"];

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}
function rowToEntry(r) {
  if (!r) return null;
  return { ...r, featured: !!r.featured };
}
function cleanEntry(input, existing = {}) {
  const e = { ...existing };
  for (const c of ENTRY_COLS) {
    if (input[c] !== undefined) e[c] = input[c];
    // قبول أسماء نسخة Muse عند الاستيراد
    if (c === "image_key" && input.imageKey !== undefined) e[c] = input.imageKey;
    if (c === "image_url" && input.imageUrl !== undefined && input.imageUrl) e[c] = input.imageUrl;
    if (c === "updated_at" && input.updatedAt !== undefined) e[c] = input.updatedAt;
  }
  e.slug = String(e.slug || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  e.title = String(e.title || "").trim();
  if (!TYPES.includes(e.type)) e.type = "site";
  for (const c of ["subtitle","summary","body","highlights","sources","certainty","era","period","region","tags","image_key","image_url","status","updated_at"]) {
    e[c] = String(e[c] ?? "");
  }
  if (!["published","draft","review"].includes(e.status)) e.status = "published";
  e.lat = e.lat === null || e.lat === "" || e.lat === undefined ? null : Number(e.lat);
  e.lng = e.lng === null || e.lng === "" || e.lng === undefined ? null : Number(e.lng);
  if (Number.isNaN(e.lat)) e.lat = null;
  if (Number.isNaN(e.lng)) e.lng = null;
  e.featured = e.featured ? 1 : 0;
  e.views = Number(e.views) || 0;
  if (!e.updated_at) e.updated_at = new Date().toISOString().slice(0, 10);
  return e;
}

// ---------- جلسة المدير (HMAC) ----------
const enc = new TextEncoder();
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i % x.length] || 0) ^ (y[i % y.length] || 0);
  return diff === 0;
}
async function makeSession(env) {
  const exp = String(Date.now() + 30 * 24 * 3600 * 1000);
  return exp + "." + (await hmac(env.SESSION_SECRET, exp));
}
async function isAdmin(request, env) {
  if (!env.SESSION_SECRET) return false;
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)athar_admin=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = decodeURIComponent(m[1]).split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return timingSafeEqual(sig, await hmac(env.SESSION_SECRET, exp));
}
const SESSION_COOKIE = (v, maxAge) =>
  `athar_admin=${encodeURIComponent(v)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const parts = (context.params.path || []).map(decodeURIComponent);
  const method = request.method;
  const db = env.DB;
  if (!db) return json({ error: "قاعدة البيانات DB غير مربوطة. راجع wrangler.toml وREADME." }, 500);

  try {
    // ---------- عام ----------
    if (parts[0] === "bootstrap" && method === "GET") {
      const { results } = await db.prepare("SELECT type, COUNT(*) n FROM entries WHERE status='published' GROUP BY type").all();
      const counts = {}; let total = 0;
      for (const r of results) { counts[r.type] = r.n; total += r.n; }
      const day = Math.floor(Date.now() / 86400000);
      const fig = await db.prepare("SELECT * FROM entries WHERE type='figure' AND status='published' ORDER BY id LIMIT 1 OFFSET ?")
        .bind(counts.figure ? day % counts.figure : 0).first();
      const sec = await db.prepare("SELECT * FROM entries WHERE type='secret' AND status='published' ORDER BY id LIMIT 1 OFFSET ?")
        .bind(counts.secret ? day % counts.secret : 0).first();
      return json({ total, counts, dailyFigure: rowToEntry(fig), dailySecret: rowToEntry(sec) });
    }

    if (parts[0] === "entries" && parts.length === 1 && method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      const type = url.searchParams.get("type") || "";
      const region = url.searchParams.get("region") || "";
      const limit = Math.min(Number(url.searchParams.get("limit")) || 300, 500);
      let sql = "SELECT * FROM entries WHERE status='published'";
      const binds = [];
      if (type) { sql += " AND type=?"; binds.push(type); }
      if (region) { sql += " AND region=?"; binds.push(region); }
      if (q) { sql += " AND (title LIKE ? OR summary LIKE ? OR body LIKE ? OR tags LIKE ? OR region LIKE ?)";
        const like = "%" + q + "%"; binds.push(like, like, like, like, like); }
      sql += " ORDER BY featured DESC, id ASC LIMIT ?";
      binds.push(limit);
      const { results } = await db.prepare(sql).bind(...binds).all();
      return json({ entries: results.map(rowToEntry), total: results.length });
    }

    if (parts[0] === "entries" && parts.length === 2 && method === "GET") {
      const slug = parts[1];
      await db.prepare("UPDATE entries SET views=views+1 WHERE slug=?").bind(slug).run();
      const row = await db.prepare("SELECT * FROM entries WHERE slug=? AND status='published'").bind(slug).first();
      if (!row) return json({ error: "المقال غير موجود" }, 404);
      const { results: related } = await db.prepare(
        "SELECT id,slug,type,title,subtitle,summary,region,period,image_url,certainty FROM entries WHERE status='published' AND slug<>? AND (type=? OR region=?) ORDER BY featured DESC, id LIMIT 6"
      ).bind(slug, row.type, row.region).all();
      return json({ entry: rowToEntry(row), related });
    }

    if (parts[0] === "comments" && method === "GET") {
      const slug = url.searchParams.get("slug") || "";
      const { results } = await db.prepare(
        "SELECT id,name,body,created_at FROM comments WHERE entry_slug=? AND status='approved' ORDER BY id DESC LIMIT 100"
      ).bind(slug).all();
      return json({ comments: results });
    }

    if (parts[0] === "comments" && method === "POST") {
      const b = await request.json().catch(() => ({}));
      const slug = String(b.slug || ""), name = String(b.name || "").trim().slice(0, 60), body = String(b.body || "").trim().slice(0, 1000);
      if (!slug || !name || body.length < 2) return json({ error: "الاسم والتعليق مطلوبان" }, 400);
      const exists = await db.prepare("SELECT id FROM entries WHERE slug=?").bind(slug).first();
      if (!exists) return json({ error: "المقال غير موجود" }, 404);
      const r = await db.prepare("INSERT INTO comments (entry_slug,name,body) VALUES (?,?,?)").bind(slug, name, body).run();
      return json({ ok: true, id: r.meta.last_row_id }, 201);
    }

    // ---------- إدارة ----------
    if (parts[0] === "admin" && parts[1] === "login" && method === "POST") {
      if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET)
        return json({ error: "لم تُضبط أسرار ADMIN_PASSWORD وSESSION_SECRET بعد. راجع README." }, 500);
      const b = await request.json().catch(() => ({}));
      if (!timingSafeEqual(String(b.password || ""), env.ADMIN_PASSWORD))
        return json({ error: "كلمة المرور غير صحيحة" }, 401);
      return json({ ok: true }, 200, { "set-cookie": SESSION_COOKIE(await makeSession(env), 30 * 24 * 3600) });
    }
    if (parts[0] === "admin" && parts[1] === "logout" && method === "POST") {
      return json({ ok: true }, 200, { "set-cookie": SESSION_COOKIE("", 0) });
    }

    if (parts[0] === "admin") {
      if (!(await isAdmin(request, env))) return json({ error: "غير مصرّح. سجّل دخول المدير أولاً." }, 401);

      if (parts[1] === "me" && method === "GET") return json({ ok: true, admin: true });

      if (parts[1] === "stats" && method === "GET") {
        const c = await db.prepare("SELECT COUNT(*) n, COALESCE(SUM(views),0) v FROM entries").first();
        const cm = await db.prepare("SELECT COUNT(*) n FROM comments").first();
        const { results: byType } = await db.prepare("SELECT type, COUNT(*) n FROM entries GROUP BY type").all();
        const { results: top } = await db.prepare("SELECT slug,title,views FROM entries ORDER BY views DESC LIMIT 10").all();
        return json({ entries: c.n, views: c.v, comments: cm.n, byType, top });
      }

      if (parts[1] === "entries" && parts.length === 2 && method === "GET") {
        const { results } = await db.prepare("SELECT * FROM entries ORDER BY id").all();
        return json({ entries: results.map(rowToEntry) });
      }
      if (parts[1] === "entries" && parts.length === 2 && method === "POST") {
        const e = cleanEntry(await request.json().catch(() => ({})));
        if (!e.slug || !e.title) return json({ error: "العنوان والمعرّف (slug) مطلوبان" }, 400);
        const sql = `INSERT INTO entries (${ENTRY_COLS.join(",")}) VALUES (${ENTRY_COLS.map(() => "?").join(",")})`;
        const r = await db.prepare(sql).bind(...ENTRY_COLS.map((c) => e[c])).run();
        return json({ ok: true, id: r.meta.last_row_id, slug: e.slug }, 201);
      }
      if (parts[1] === "entries" && parts.length === 3 && (method === "PUT" || method === "DELETE")) {
        const key = parts[2];
        const row = await db.prepare("SELECT * FROM entries WHERE slug=? OR id=?").bind(key, Number(key) || -1).first();
        if (!row) return json({ error: "المقال غير موجود" }, 404);
        if (method === "DELETE") {
          await db.prepare("DELETE FROM entries WHERE id=?").bind(row.id).run();
          await db.prepare("DELETE FROM comments WHERE entry_slug=?").bind(row.slug).run();
          return json({ ok: true, deleted: row.slug });
        }
        const e = cleanEntry(await request.json().catch(() => ({})), row);
        if (!e.title) return json({ error: "العنوان مطلوب" }, 400);
        e.updated_at = new Date().toISOString().slice(0, 10);
        const sql = `UPDATE entries SET ${ENTRY_COLS.map((c) => c + "=?").join(",")} WHERE id=?`;
        await db.prepare(sql).bind(...ENTRY_COLS.map((c) => e[c]), row.id).run();
        return json({ ok: true, slug: e.slug });
      }

      if (parts[1] === "comments" && method === "GET") {
        const { results } = await db.prepare("SELECT * FROM comments ORDER BY id DESC LIMIT 300").all();
        return json({ comments: results });
      }
      if (parts[1] === "comments" && parts.length === 3 && method === "DELETE") {
        await db.prepare("DELETE FROM comments WHERE id=?").bind(Number(parts[2])).run();
        return json({ ok: true });
      }

      if (parts[1] === "export" && method === "GET") {
        const { results: entries } = await db.prepare("SELECT * FROM entries ORDER BY id").all();
        const { results: comments } = await db.prepare("SELECT * FROM comments ORDER BY id").all();
        return new Response(JSON.stringify({ app: "athar-civilizations", exportedAt: new Date().toISOString(), entries, comments }, null, 1), {
          headers: { ...JSON_HEADERS, "content-disposition": 'attachment; filename="athar-backup.json"' },
        });
      }
      if (parts[1] === "import" && method === "POST") {
        const b = await request.json().catch(() => ({}));
        const list = Array.isArray(b) ? b : b.entries;
        if (!Array.isArray(list)) return json({ error: "الملف لا يحتوي قائمة entries" }, 400);
        let n = 0;
        const stmts = [];
        for (const item of list) {
          const e = cleanEntry(item);
          if (!e.slug || !e.title) continue;
          stmts.push(db.prepare(
            `INSERT INTO entries (${ENTRY_COLS.join(",")}) VALUES (${ENTRY_COLS.map(() => "?").join(",")})
             ON CONFLICT(slug) DO UPDATE SET ${ENTRY_COLS.filter((c) => c !== "slug").map((c) => c + "=excluded." + c).join(",")}`
          ).bind(...ENTRY_COLS.map((c) => e[c])));
          n++;
        }
        if (stmts.length) await db.batch(stmts);
        return json({ ok: true, imported: n });
      }

      if (parts[1] === "media" && method === "GET") {
        if (!env.MEDIA) return json({ error: "تخزين R2 (MEDIA) غير مربوط" }, 500);
        const list = await env.MEDIA.list({ limit: 200 });
        return json({ media: list.objects.map((o) => ({ key: o.key, size: o.size, url: "/media/" + o.key })) });
      }
      if (parts[1] === "media" && method === "POST") {
        if (!env.MEDIA) return json({ error: "تخزين R2 (MEDIA) غير مربوط" }, 500);
        const form = await request.formData().catch(() => null);
        const file = form && form.get("file");
        if (!file || typeof file === "string") return json({ error: "لم يصل أي ملف" }, 400);
        if (file.size > 8 * 1024 * 1024) return json({ error: "الملف أكبر من 8MB" }, 400);
        const safe = (file.name || "image").replace(/[^\w.\-]+/g, "-");
        const key = `uploads/${Date.now()}-${safe}`;
        await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
        return json({ ok: true, key, url: "/media/" + key }, 201);
      }
    }

    return json({ error: "المسار غير موجود: /api/" + parts.join("/") }, 404);
  } catch (err) {
    return json({ error: "خطأ في الخادم: " + (err && err.message ? err.message : String(err)) }, 500);
  }
}
