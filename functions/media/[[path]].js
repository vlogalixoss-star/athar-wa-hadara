// تقديم الصور المرفوعة من تخزين R2 عبر /media/...
export async function onRequest(context) {
  const { env } = context;
  if (!env.MEDIA) return new Response("R2 غير مربوط", { status: 500 });
  const key = (context.params.path || []).map(decodeURIComponent).join("/");
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response("غير موجود", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  return new Response(obj.body, { headers });
}
