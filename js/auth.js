/* ==========================================================================
   منطق صفحه‌ی ورود / ثبت‌نام
   ========================================================================== */

const AuthUI = (() => {
  let signupMethod = 'string'; // 'string' | 'words'
  let loginMethod = 'string';
  let pendingPreview = null;

  function el(id) { return document.getElementById(id); }

  function switchAuthTab(tab) {
    el('tab-login').classList.toggle('active', tab === 'login');
    el('tab-signup').classList.toggle('active', tab === 'signup');
    el('panel-login').classList.toggle('active', tab === 'login');
    el('panel-signup').classList.toggle('active', tab === 'signup');
  }

  function setSignupMethod(method) {
    signupMethod = method;
    el('signup-chip-string').classList.toggle('active', method === 'string');
    el('signup-chip-words').classList.toggle('active', method === 'words');
    el('signup-generate-area').innerHTML = '';
    el('signup-confirm-area').classList.add('hidden');
    pendingPreview = null;
  }

  function setLoginMethod(method) {
    loginMethod = method;
    el('login-chip-string').classList.toggle('active', method === 'string');
    el('login-chip-words').classList.toggle('active', method === 'words');
    el('login-string-field').classList.toggle('hidden', method !== 'string');
    el('login-words-field').classList.toggle('hidden', method !== 'words');
  }

  function generateForSignup() {
    pendingPreview = Store.makePreview();
    const area = el('signup-generate-area');
    if (signupMethod === 'string') {
      area.innerHTML = `
        <span class="field-label">رشته امنیتی شما (آن را در جای امنی ذخیره کنید)</span>
        <div class="secret-box" style="user-select:all;">${pendingPreview.secret}</div>
      `;
    } else {
      area.innerHTML = `
        <span class="field-label">۱۲ کلمه‌ی شما (به ترتیب و در جای امنی ذخیره کنید)</span>
        <div class="word-grid">
          ${pendingPreview.words.map((w, i) => `<div class="word-chip"><b>${Jalali.toFaDigits(i + 1)}</b>${w}</div>`).join('')}
        </div>
      `;
    }
    el('signup-confirm-area').classList.remove('hidden');
  }

  async function confirmSignup() {
    if (!pendingPreview) return;
    const displayName = el('signup-name').value.trim() || 'کاربر';
    try {
      await Store.commitUser({
        displayName,
        secret: pendingPreview.secret,
        words: pendingPreview.words,
      });
      await App.boot();
    } catch (e) {
      toast(e.message || 'خطا در ثبت‌نام، دوباره تلاش کنید', true);
    }
  }

  async function tryLogin() {
    let payload;
    if (loginMethod === 'string') {
      const val = el('login-secret').value.trim();
      if (!val) { toast('رشته امنیتی را وارد کنید', true); return; }
      payload = { method: 'secret', secret: val };
    } else {
      const val = el('login-words').value.trim();
      if (!val) { toast('کلمات را وارد کنید', true); return; }
      const words = val.split(/\s+/);
      if (words.length !== 12) { toast('باید دقیقاً ۱۲ کلمه وارد کنید', true); return; }
      payload = { method: 'words', words };
    }
    try {
      await Store.login(payload);
      await App.boot();
    } catch (e) {
      toast(e.message || 'حساب کاربری پیدا نشد', true);
    }
  }

  function toast(msg, isError) {
    const t = document.createElement('div');
    t.className = 'toast glass';
    t.style.color = isError ? 'var(--danger)' : 'var(--ink)';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  async function logout() {
    await Store.logoutRemote();
    location.reload();
  }

  return {
    switchAuthTab, setSignupMethod, setLoginMethod,
    generateForSignup, confirmSignup, tryLogin, logout, toast,
  };
})();
