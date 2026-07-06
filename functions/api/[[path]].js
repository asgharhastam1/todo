/* ==========================================================================
   بک‌اند API — Cloudflare Pages Functions + پایگاه‌داده D1
   مسیرها:
     POST /api/signup   { displayName, secret, words[12] }        -> { token, user }
     POST /api/login    { method:'secret', secret } یا { method:'words', words[12] } -> { token, user }
     GET  /api/me        (Authorization: Bearer TOKEN)             -> { user }
     POST /api/logout    (Authorization: Bearer TOKEN)              -> { ok }
     GET  /api/data       (Authorization: Bearer TOKEN)             -> { data }
     PUT  /api/data       (Authorization: Bearer TOKEN) { categories, tasks } -> { ok }
   ========================================================================== */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

function err(message, status = 400) {
  return json({ error: message }, status);
}

function genId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}
function genToken() {
  return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
}

function defaultData() {
  return {
    categories: [{ id: 'uncategorized', name: 'بدون دسته‌بندی', color: '#8a8fb3', builtin: true }],
    tasks: [],
  };
}

function serializeUser(u) {
  return {
    id: u.id,
    displayName: u.display_name,
    secret: u.secret,
    words: JSON.parse(u.words),
    createdAt: u.created_at,
  };
}

function authToken(request) {
  const h = request.headers.get('Authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

async function getUserByToken(env, token) {
  if (!token) return null;
  const session = await env.DB.prepare('SELECT user_id FROM sessions WHERE token = ?').bind(token).first();
  if (!session) return null;
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(session.user_id).first();
  return user || null;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env.DB) {
    return err('پایگاه‌داده D1 به این پروژه متصل نشده است (باینداینگ DB را در تنظیمات Pages اضافه کنید).', 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '');
  const method = request.method;

  try {
    if (path === 'signup' && method === 'POST') return await handleSignup(request, env);
    if (path === 'login' && method === 'POST') return await handleLogin(request, env);
    if (path === 'me' && method === 'GET') return await handleMe(request, env);
    if (path === 'logout' && method === 'POST') return await handleLogout(request, env);
    if (path === 'data' && method === 'GET') return await handleGetData(request, env);
    if (path === 'data' && method === 'PUT') return await handleSaveData(request, env);
    return err('مسیر یافت نشد', 404);
  } catch (e) {
    return err('خطای داخلی سرور: ' + (e && e.message ? e.message : 'unknown'), 500);
  }
}

async function handleSignup(request, env) {
  const body = await request.json().catch(() => ({}));
  const displayName = String(body.displayName || 'کاربر').trim().slice(0, 60) || 'کاربر';
  const secret = String(body.secret || '').trim();
  const words = Array.isArray(body.words) ? body.words.map((w) => String(w).trim()).filter(Boolean) : [];

  if (secret.length < 16) return err('رشته امنیتی نامعتبر است');
  if (words.length !== 12) return err('باید دقیقاً ۱۲ کلمه ارسال شود');

  const id = genId('u');
  const now = Date.now();

  try {
    await env.DB.prepare(
      'INSERT INTO users (id, display_name, secret, words, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(id, displayName, secret, JSON.stringify(words), now).run();
  } catch (e) {
    return err('این کد ورود قبلاً استفاده شده؛ دوباره تلاش کنید', 409);
  }

  await env.DB.prepare(
    'INSERT INTO user_data (user_id, data, updated_at) VALUES (?, ?, ?)'
  ).bind(id, JSON.stringify(defaultData()), now).run();

  const token = genToken();
  await env.DB.prepare(
    'INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)'
  ).bind(token, id, now).run();

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  return json({ token, user: serializeUser(user) });
}

async function handleLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  let user = null;

  if (body.method === 'words') {
    const words = Array.isArray(body.words) ? body.words.map((w) => String(w).trim()).filter(Boolean) : [];
    if (words.length !== 12) return err('باید دقیقاً ۱۲ کلمه وارد کنید');
    user = await env.DB.prepare('SELECT * FROM users WHERE words = ?').bind(JSON.stringify(words)).first();
  } else {
    const secret = String(body.secret || '').trim();
    if (!secret) return err('رشته امنیتی را وارد کنید');
    user = await env.DB.prepare('SELECT * FROM users WHERE secret = ?').bind(secret).first();
  }

  if (!user) return err('حساب کاربری پیدا نشد', 404);

  const token = genToken();
  await env.DB.prepare(
    'INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)'
  ).bind(token, user.id, Date.now()).run();

  return json({ token, user: serializeUser(user) });
}

async function handleMe(request, env) {
  const user = await getUserByToken(env, authToken(request));
  if (!user) return err('نشست نامعتبر است', 401);
  return json({ user: serializeUser(user) });
}

async function handleLogout(request, env) {
  const token = authToken(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json({ ok: true });
}

async function handleGetData(request, env) {
  const user = await getUserByToken(env, authToken(request));
  if (!user) return err('نشست نامعتبر است', 401);
  const row = await env.DB.prepare('SELECT data FROM user_data WHERE user_id = ?').bind(user.id).first();
  const data = row ? JSON.parse(row.data) : defaultData();
  return json({ data });
}

async function handleSaveData(request, env) {
  const user = await getUserByToken(env, authToken(request));
  if (!user) return err('نشست نامعتبر است', 401);
  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.tasks) || !Array.isArray(body.categories)) {
    return err('داده نامعتبر است');
  }
  const payload = JSON.stringify({ categories: body.categories, tasks: body.tasks });
  await env.DB.prepare(
    `INSERT INTO user_data (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).bind(user.id, payload, Date.now()).run();
  return json({ ok: true });
}
