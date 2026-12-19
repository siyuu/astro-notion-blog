interface Env {
  DB: D1Database;
}

// ハッシュ化
async function hashIp(ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${ip}:${salt}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 現在のいいね数を取得 (GET /api/like?slug=xxx)
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const slug = url.searchParams.get('slug');
  if (!slug) {
    return Response.json({ error: 'slug is required' }, { status: 400 });
  }

  const row = await context.env.DB.prepare(
    'SELECT COUNT(*) as count FROM likes WHERE slug = ?'
  )
    .bind(slug)
    .first<{ count: number }>();

  return Response.json({ count: row?.count ?? 0 });
};

// いいねを追加 (POST /api/like)
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const body = (await context.request.json().catch(() => null)) as {
    slug?: string;
  } | null;
  const slug = body?.slug?.trim();
  if (!slug) {
    return Response.json({ error: 'slug is required' }, { status: 400 });
  }

  // ハッシュ化
  const ip = context.request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipHash = await hashIp(ip, slug);

  const result = await context.env.DB.prepare(
    'INSERT OR IGNORE INTO likes (slug, ip_hash) VALUES (?, ?)'
  )
    .bind(slug, ipHash)
    .run();

  const row = await context.env.DB.prepare(
    'SELECT COUNT(*) as count FROM likes WHERE slug = ?'
  )
    .bind(slug)
    .first<{ count: number }>();

  return Response.json({
    count: row?.count ?? 0,
    alreadyLiked: result.meta.changes === 0,
  });
};