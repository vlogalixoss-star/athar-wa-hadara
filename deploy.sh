#!/usr/bin/env bash
# أثر وحضارة — نشر كامل على Cloudflare بأمر واحد
# الاستعمال:  bash deploy.sh
# ينشئ D1 وR2، يزرع المقالات الـ168، يضبط الأسرار، وينشر الموقع.
# آمن لإعادة التشغيل: يعيد استعمال ما أُنشئ من قبل بدل تكراره.
set -euo pipefail
cd "$(dirname "$0")"

PROJECT="athar-civilizations"
DB_NAME="athar-db"
BUCKET="athar-media"

say() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nخطأ: %s\n' "$*" >&2; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js غير مثبّت. ثبّت نسخة LTS من https://nodejs.org ثم أعد التشغيل."
command -v npm  >/dev/null 2>&1 || fail "npm غير موجود. ثبّت Node.js LTS من https://nodejs.org ثم أعد التشغيل."

if [ ! -x node_modules/.bin/wrangler ]; then
  say "تثبيت أداة النشر Wrangler (مرة واحدة)…"
  npm install --no-audit --no-fund
fi
WRANGLER="npx wrangler"

# --- تسجيل الدخول -----------------------------------------------------------
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  if ! $WRANGLER whoami >/dev/null 2>&1; then
    say "تسجيل الدخول إلى Cloudflare (سيفتح المتصفح للموافقة)…"
    $WRANGLER login
  fi
fi

# --- قاعدة البيانات D1 ------------------------------------------------------
d1_id() {
  $WRANGLER d1 list --json 2>/dev/null | node -e '
    let s = "";
    process.stdin.on("data", d => s += d).on("end", () => {
      try {
        const rows = JSON.parse(s.slice(s.indexOf("[")));
        const db = rows.find(r => r.name === process.argv[1]);
        if (db) process.stdout.write(db.uuid || db.database_id || "");
      } catch (e) { /* لا قاعدة بعد */ }
    });' "$DB_NAME"
}

say "قاعدة البيانات D1 ($DB_NAME)…"
DB_ID="$(d1_id || true)"
if [ -z "$DB_ID" ]; then
  $WRANGLER d1 create "$DB_NAME"
  DB_ID="$(d1_id || true)"
fi
[ -n "$DB_ID" ] || fail "تعذّر الحصول على معرّف قاعدة البيانات. تحقق من تسجيل الدخول ثم أعد التشغيل."
echo "database_id: $DB_ID"

# كتابة المعرّف في wrangler.toml تلقائياً (دون نسخ يدوي)
node -e '
  const fs = require("fs");
  const id = process.argv[1];
  let t = fs.readFileSync("wrangler.toml", "utf8");
  t = t.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${id}"`);
  fs.writeFileSync("wrangler.toml", t);
' "$DB_ID"

# --- تخزين الصور R2 ---------------------------------------------------------
say "تخزين الصور R2 ($BUCKET)…"
if ! $WRANGLER r2 bucket list 2>/dev/null | grep -q "$BUCKET"; then
  if ! $WRANGLER r2 bucket create "$BUCKET"; then
    fail "تعذّر إنشاء R2. فعّل R2 أول مرة من لوحة Cloudflare (قسم R2 — مجاني ضمن الحدود، وقد يطلب وسيلة دفع للتحقق فقط)، ثم أعد تشغيل هذا السكربت."
  fi
fi

# --- زرع المقالات -----------------------------------------------------------
say "إنشاء الجداول وزرع المقالات الـ168…"
CI=true $WRANGLER d1 migrations apply "$DB_NAME" --remote

# --- مشروع Pages ------------------------------------------------------------
say "مشروع Pages ($PROJECT)…"
if ! $WRANGLER pages project list --json 2>/dev/null | grep -q "\"$PROJECT\""; then
  $WRANGLER pages project create "$PROJECT" --production-branch main
fi

# --- الأسرار ----------------------------------------------------------------
say "أسرار لوحة الإدارة…"
if [ -z "${ADMIN_PASSWORD:-}" ]; then
  while true; do
    read -r -s -p "اختر كلمة مرور المدير (8 أحرف على الأقل، لن تظهر): " ADMIN_PASSWORD; echo
    read -r -s -p "أعد كتابتها للتأكيد: " ADMIN_PASSWORD_CONFIRM; echo
    if [ "${#ADMIN_PASSWORD}" -lt 8 ]; then echo "قصيرة جداً، حاول مرة أخرى."; continue; fi
    if [ "$ADMIN_PASSWORD" != "$ADMIN_PASSWORD_CONFIRM" ]; then echo "الكلمتان مختلفتان، حاول مرة أخرى."; continue; fi
    break
  done
  unset ADMIN_PASSWORD_CONFIRM
fi
printf '%s' "$ADMIN_PASSWORD" | $WRANGLER pages secret put ADMIN_PASSWORD --project-name "$PROJECT"
unset ADMIN_PASSWORD

SESSION_SECRET="${SESSION_SECRET:-$(node -e 'console.log(require("crypto").randomBytes(36).toString("hex"))')}"
printf '%s' "$SESSION_SECRET" | $WRANGLER pages secret put SESSION_SECRET --project-name "$PROJECT"
unset SESSION_SECRET

# --- النشر ------------------------------------------------------------------
say "نشر الموقع…"
$WRANGLER pages deploy public --project-name "$PROJECT" --branch main --commit-dirty=true

say "تم النشر. رابط الموقع يظهر أعلاه (ينتهي بـ pages.dev)، ولوحة الإدارة في: رابط-الموقع/admin.html"
echo "احتفظ بكلمة مرور المدير في مكان آمن، ونزّل نسخة JSON احتياطية من لوحة الإدارة من وقت لآخر."
