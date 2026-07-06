/* ==========================================================================
   لایه ارتباط با بک‌اند (Cloudflare Pages Functions + D1)
   اگر بک‌اند را جدا از این سایت روی Worker/دامنه‌ی دیگری مستقر کردید،
   مقدار BASE را به آدرس کامل آن تغییر دهید، مثلاً:
   const BASE = 'https://my-todo-api.example.workers.dev';
   ========================================================================== */

const Api = (() => {
  const BASE = '';

  async function request(path, { method = 'GET', body, token } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        keepalive: method !== 'GET',
      });
    } catch (e) {
      throw new Error('اتصال به سرور برقرار نشد. اتصال اینترنت را بررسی کنید.');
    }

    let payload = null;
    try { payload = await res.json(); } catch (e) { /* بدنه‌ی خالی */ }

    if (!res.ok) {
      const msg = (payload && payload.error) || `خطای سرور (${res.status})`;
      throw new Error(msg);
    }
    return payload;
  }

  return {
    signup: (data) => request('/api/signup', { method: 'POST', body: data }),
    login: (data) => request('/api/login', { method: 'POST', body: data }),
    me: (token) => request('/api/me', { token }),
    logout: (token) => request('/api/logout', { method: 'POST', token }),
    getData: (token) => request('/api/data', { token }),
    saveData: (token, data) => request('/api/data', { method: 'PUT', body: data, token }),
  };
})();
