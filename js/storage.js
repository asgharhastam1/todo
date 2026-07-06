/* ==========================================================================
   لایه ذخیره‌سازی — حالا داده‌های کاربران و وظایف در پایگاه‌داده Cloudflare D1
   (از طریق js/api.js) نگهداری می‌شوند، نه در localStorage. فقط توکن نشست
   فعلی، برای راحتی، در localStorage همان مرورگر ذخیره می‌شود.
   ========================================================================== */

const Store = (() => {
  const K_TOKEN = 'todo_token_v1';

  let saveTimer = null;
  let pendingData = null;
  const SAVE_DEBOUNCE_MS = 700;

  function taskId() {
    return 't_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  function catId() {
    return 'c_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36);
  }

  function randomSecret(len = 32) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const arr = new Uint32Array(len);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    let out = '';
    for (let i = 0; i < len; i += 1) out += chars[arr[i] % chars.length];
    return out;
  }

  function randomWords(count = 12) {
    const arr = new Uint32Array(count);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    const words = [];
    const used = new Set();
    for (let i = 0; i < count; i += 1) {
      let idx = arr[i] % WORDLIST.length;
      while (used.has(idx)) idx = (idx + 1) % WORDLIST.length;
      used.add(idx);
      words.push(WORDLIST[idx]);
    }
    return words;
  }

  // پیش‌نمایش رشته/کلمات پیش از تایید نهایی ثبت‌نام — کاملاً محلی و بدون تماس با سرور
  function makePreview() {
    return { secret: randomSecret(32), words: randomWords(12) };
  }

  function defaultCategories() {
    return [{ id: 'uncategorized', name: 'بدون دسته‌بندی', color: '#8a8fb3', builtin: true }];
  }

  function getToken() { return localStorage.getItem(K_TOKEN); }
  function setToken(t) { localStorage.setItem(K_TOKEN, t); }
  function getSession() { return getToken(); }
  function clearSession() { localStorage.removeItem(K_TOKEN); }

  // ثبت‌نام: رشته/کلماتی که در makePreview ساخته و به کاربر نشان داده شده را به سرور می‌فرستد
  async function commitUser({ displayName, secret, words }) {
    const res = await Api.signup({ displayName, secret, words });
    setToken(res.token);
    return res.user;
  }

  // ورود با رشته امنیتی یا ۱۲ کلمه
  async function login(payload) {
    const res = await Api.login(payload);
    setToken(res.token);
    return res.user;
  }

  // بازیابی کاربر فعلی از روی توکن ذخیره‌شده (برای حفظ نشست بعد از رفرش صفحه)
  async function getCurrentUser() {
    const token = getToken();
    if (!token) return null;
    try {
      const res = await Api.me(token);
      return res.user;
    } catch (e) {
      clearSession();
      return null;
    }
  }

  async function fetchData() {
    const token = getToken();
    if (!token) return { categories: defaultCategories(), tasks: [] };
    const res = await Api.getData(token);
    const d = res.data;
    if (!d.categories || !d.categories.find((c) => c.id === 'uncategorized')) {
      d.categories = [...defaultCategories(), ...(d.categories || [])];
    }
    return d;
  }

  // ذخیره‌سازی با debounce تا با هر تغییر کوچک درخواست جداگانه به سرور نرود
  function saveData(data) {
    pendingData = data;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }

  async function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!pendingData) return;
    const token = getToken();
    if (!token) { pendingData = null; return; }
    const toSave = pendingData;
    pendingData = null;
    try {
      await Api.saveData(token, toSave);
    } catch (e) {
      // در صورت خطای شبکه، داده در صف می‌ماند تا تلاش بعدی آن را ارسال کند
      pendingData = toSave;
      console.error('خطا در ذخیره‌سازی وظایف:', e);
    }
  }

  window.addEventListener('beforeunload', () => { flush(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });

  async function logoutRemote() {
    const token = getToken();
    clearSession();
    if (token) {
      try { await Api.logout(token); } catch (e) { /* بی‌اهمیت است، توکن محلی پاک شده */ }
    }
  }

  return {
    makePreview, commitUser, login, getCurrentUser,
    getSession, clearSession, logoutRemote,
    fetchData, saveData, flush,
    taskId, catId,
  };
})();
