/* ==========================================================================
   منطق اصلی اپلیکیشن فهرست کارها
   ========================================================================== */

const App = (() => {
  const DAY_LABELS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const DAY_SHORT = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'];
  // ترتیب نمایش هفته شمسی: شنبه تا جمعه => بر اساس جاوااسکریپت گتدی (شنبه=6)
  const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

  const PALETTE = ['#7c5cff', '#38d6d6', '#ff7ab8', '#ffb545', '#2fd18f', '#5c9eff', '#ff5c7a', '#c084fc'];

  let user = null;
  let data = { categories: [], tasks: [] };
  let currentView = 'home';
  let selectedDay = new Date().getDay();
  let filterCategory = 'all';
  let sortMode = 'manual';
  let sortDir = 'desc';
  let editMode = false;
  let editingTaskId = null;
  let editingCategoryColor = PALETTE[0];
  let dragSrcId = null;

  function el(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function persist() { Store.saveData(data); }

  async function boot() {
    applyTheme(localStorage.getItem('todo_theme') || 'light');
    const token = Store.getSession();
    if (!token) { showAuth(); return; }
    try {
      user = await Store.getCurrentUser();
      if (!user) { showAuth(); return; }
      data = await Store.fetchData();
    } catch (e) {
      showAuth();
      return;
    }
    showApp();
    renderTopbar();
    renderAvatar();
    goView('home');
  }

  function showAuth() {
    el('auth-screen').classList.remove('hidden');
    el('app-shell').classList.add('hidden');
    el('bottom-nav').classList.add('hidden');
    el('fab-add').classList.add('hidden');
  }
  function showApp() {
    el('auth-screen').classList.add('hidden');
    el('app-shell').classList.remove('hidden');
    el('bottom-nav').classList.remove('hidden');
    el('fab-add').classList.remove('hidden');
  }

  /* ---------------- تم ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('todo_theme', theme);
    const icon = theme === 'dark' ? ICONS.sun : ICONS.moon;
    qsa('.theme-icon-slot').forEach((s) => { s.innerHTML = icon; });
    const chk = el('theme-switch-input');
    if (chk) chk.checked = theme === 'dark';
  }
  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  /* ---------------- بالای صفحه ---------------- */
  function renderTopbar() {
    el('topbar-date').textContent = Jalali.formatToday();
  }
  function renderAvatar() {
    const initial = (user.displayName || 'ک').trim()[0] || 'ک';
    el('avatar-btn').textContent = initial;
  }

  /* ---------------- ناوبری ---------------- */
  function goView(view) {
    currentView = view;
    qsa('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    el('fab-add').classList.toggle('hidden', view === 'settings');
    renderCurrentView();
  }

  function renderCurrentView() {
    const root = el('view-root');
    if (currentView === 'home') { root.innerHTML = homeTemplate(); afterHomeRender(); }
    else if (currentView === 'categories') { root.innerHTML = categoriesTemplate(); afterCategoriesRender(); }
    else if (currentView === 'settings') { root.innerHTML = settingsTemplate(); afterSettingsRender(); }
  }

  /* ==========================================================================
     صفحه‌ی اصلی (خانه)
     ========================================================================== */
  function homeTemplate() {
    return `
      <div class="week-strip" id="week-strip"></div>
      <div class="day-remaining glass" id="day-remaining"></div>
      <div class="toolbar">
        <div class="chip-scroll" id="cat-filter-scroll"></div>
        <select class="sort-select" id="sort-select">
          <option value="manual">پیش‌فرض</option>
          <option value="priority-desc">اولویت: زیاد به کم</option>
          <option value="priority-asc">اولویت: کم به زیاد</option>
          <option value="hours-asc">زمان: کم به زیاد</option>
          <option value="hours-desc">زمان: زیاد به کم</option>
          <option value="category">دسته‌بندی</option>
        </select>
      </div>
      <div class="edit-toggle-row">
        <button class="btn btn-outline btn-sm" id="edit-toggle-btn">${editMode ? 'پایان ویرایش' : 'ادیت / جابه‌جایی'}</button>
      </div>
      <div id="task-list-wrap"></div>
    `;
  }

  function afterHomeRender() {
    el('sort-select').value = sortMode;
    el('sort-select').addEventListener('change', (e) => {
      sortMode = e.target.value;
      editMode = false;
      renderTaskListWrap();
      updateEditButtonState();
    });
    el('edit-toggle-btn').addEventListener('click', () => {
      editMode = !editMode;
      renderTaskListWrap();
      el('edit-toggle-btn').textContent = editMode ? 'پایان ویرایش' : 'ادیت / جابه‌جایی';
    });
    renderWeekStrip();
    renderCatFilter();
    renderTaskListWrap();
    updateEditButtonState();
  }

  function updateEditButtonState() {
    const btn = el('edit-toggle-btn');
    if (!btn) return;
    const allowed = sortMode === 'manual';
    btn.disabled = !allowed;
    btn.title = allowed ? '' : 'برای جابه‌جایی دستی، مرتب‌سازی را روی «پیش‌فرض» بگذارید';
  }

  function renderWeekStrip() {
    const wrap = el('week-strip');
    const todayIdx = new Date().getDay();
    wrap.innerHTML = WEEK_ORDER.map((dayIdx) => {
      const tasksForDay = data.tasks.filter((t) => t.days.includes(dayIdx));
      const total = tasksForDay.reduce((s, t) => s + t.estimateHours, 0);
      const doneH = tasksForDay.filter((t) => t.done).reduce((s, t) => s + t.estimateHours, 0);
      const remaining = Math.max(total - doneH, 0);
      const pct = total > 0 ? Math.min(doneH / total, 1) : 0;
      const circumference = 2 * Math.PI * 14;
      const offset = circumference * (1 - pct);
      const isActive = dayIdx === selectedDay;
      const isToday = dayIdx === todayIdx;
      return `
        <div class="day-pill glass ${isActive ? 'active' : ''} ${isToday ? 'today' : ''}" data-day="${dayIdx}">
          <span class="dname">${DAY_SHORT[dayIdx]}</span>
          <div class="ring-wrap">
            <svg viewBox="0 0 34 34" width="34" height="34">
              <defs>
                <linearGradient id="ringGrad-${dayIdx}" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="var(--accent-a)"/>
                  <stop offset="100%" stop-color="var(--accent-b)"/>
                </linearGradient>
              </defs>
              <circle class="ring-bg" cx="17" cy="17" r="14"></circle>
              <circle class="ring-fg" cx="17" cy="17" r="14" stroke="url(#ringGrad-${dayIdx})" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
            </svg>
            <div class="ring-txt">${Jalali.toFaDigits(tasksForDay.length)}</div>
          </div>
        </div>
      `;
    }).join('');
    qsa('.day-pill', wrap).forEach((p) => {
      p.addEventListener('click', () => {
        selectedDay = parseInt(p.dataset.day, 10);
        renderWeekStrip();
        renderDayRemaining();
        renderTaskListWrap();
      });
    });
    renderDayRemaining();
  }

  function renderDayRemaining() {
    const box = el('day-remaining');
    const tasksForDay = data.tasks.filter((t) => t.days.includes(selectedDay));
    const total = tasksForDay.reduce((s, t) => s + t.estimateHours, 0);
    const doneH = tasksForDay.filter((t) => t.done).reduce((s, t) => s + t.estimateHours, 0);
    const remaining = Math.max(total - doneH, 0);
    box.innerHTML = `
      <span>ساعت باقی‌مانده‌ی ${DAY_LABELS[selectedDay]}</span>
      <b>${Jalali.toFaDigits(formatHours(remaining))} از ${Jalali.toFaDigits(formatHours(total))} ساعت</b>
    `;
  }

  function formatHours(h) {
    if (Number.isInteger(h)) return h;
    return Math.round(h * 100) / 100;
  }

  function renderCatFilter() {
    const wrap = el('cat-filter-scroll');
    const cats = data.categories;
    const chips = [{ id: 'all', name: 'همه', color: '#8a8fb3' }, ...cats];
    wrap.innerHTML = chips.map((c) => `
      <div class="cat-chip ${filterCategory === c.id ? 'active' : ''}" data-cat="${c.id}">
        <span class="dot" style="background:${c.color}"></span>${c.name}
      </div>
    `).join('');
    qsa('.cat-chip', wrap).forEach((chip) => {
      chip.addEventListener('click', () => {
        filterCategory = chip.dataset.cat;
        renderCatFilter();
        renderTaskListWrap();
      });
    });
  }

  function getFilteredSortedTasks() {
    let list = data.tasks.filter((t) => t.days.includes(selectedDay));
    if (filterCategory !== 'all') list = list.filter((t) => t.categoryId === filterCategory);

    if (sortMode === 'manual') {
      list = list.slice().sort((a, b) => a.order - b.order);
    } else if (sortMode === 'priority-desc') {
      list = list.slice().sort((a, b) => b.priority - a.priority);
    } else if (sortMode === 'priority-asc') {
      list = list.slice().sort((a, b) => a.priority - b.priority);
    } else if (sortMode === 'hours-asc') {
      list = list.slice().sort((a, b) => a.estimateHours - b.estimateHours);
    } else if (sortMode === 'hours-desc') {
      list = list.slice().sort((a, b) => b.estimateHours - a.estimateHours);
    } else if (sortMode === 'category') {
      list = list.slice().sort((a, b) => a.order - b.order);
    }
    return list;
  }

  function renderTaskListWrap() {
    const wrap = el('task-list-wrap');
    const list = getFilteredSortedTasks();

    if (list.length === 0) {
      wrap.innerHTML = `
        <div class="empty-state">
          ${ICONS.emptyBox}
          <p>برای «${DAY_LABELS[selectedDay]}» کاری ثبت نشده است.</p>
        </div>`;
      return;
    }

    if (sortMode === 'category') {
      const groups = {};
      data.categories.forEach((c) => { groups[c.id] = []; });
      list.forEach((t) => {
        if (!groups[t.categoryId]) groups[t.categoryId] = [];
        groups[t.categoryId].push(t);
      });
      wrap.innerHTML = data.categories.map((c) => {
        const items = groups[c.id] || [];
        if (items.length === 0) return '';
        return `
          <div class="category-group">
            <div class="category-group-title"><span class="dot" style="background:${c.color}"></span>${c.name} <span style="color:var(--ink-soft); font-weight:400;">(${Jalali.toFaDigits(items.length)})</span></div>
            <div class="task-list" data-group="${c.id}">
              ${items.map((t) => taskCardTemplate(t)).join('')}
            </div>
          </div>
        `;
      }).join('');
    } else {
      wrap.innerHTML = `<div class="task-list" id="main-task-list">${list.map((t) => taskCardTemplate(t)).join('')}</div>`;
    }

    bindTaskCardEvents();
    if (editMode && sortMode === 'manual') enableDragReorder();
  }

  function taskCardTemplate(t) {
    const cat = data.categories.find((c) => c.id === t.categoryId) || data.categories[0];
    const stars = Array.from({ length: 5 }, (_, i) => `
      <svg viewBox="0 0 24 24" style="${i < t.priority ? `fill:${'var(--star-on)'};stroke:var(--star-on)` : 'fill:none;stroke:var(--star-off)'}">
        <polygon points="12 2 15 9 22 9.5 16.5 14 18.5 21.5 12 17.5 5.5 21.5 7.5 14 2 9.5 9 9"/>
      </svg>`).join('');
    const dayDots = WEEK_ORDER.map((d) => `<span class="day-dot ${t.days.includes(d) ? 'on' : ''}">${DAY_SHORT[d]}</span>`).join('');
    return `
      <div class="task-card glass ${t.done ? 'done' : ''} ${editMode && sortMode === 'manual' ? '' : ''}" data-id="${t.id}" ${editMode && sortMode === 'manual' ? 'draggable="true"' : ''}>
        ${editMode && sortMode === 'manual' ? `<span class="drag-handle">${ICONS.grip}</span>` : ''}
        <button class="check-btn ${t.done ? 'checked' : ''}" data-action="toggle" data-id="${t.id}">${ICONS.check}</button>
        <div class="task-body">
          <p class="task-title">${escapeHTML(t.title)}</p>
          <div class="task-meta">
            <span class="meta-pill">${ICONS.clock}${Jalali.toFaDigits(formatHours(t.estimateHours))} ساعت</span>
            <span class="meta-pill stars-mini">${stars}</span>
            <span class="meta-pill"><span class="dot" style="width:7px;height:7px;border-radius:50%;background:${cat.color}"></span>${cat.name}</span>
            <span class="days-mini">${dayDots}</span>
          </div>
        </div>
        <div class="task-actions">
          <button data-action="edit" data-id="${t.id}" title="ویرایش">${ICONS.edit}</button>
          <button data-action="delete" data-id="${t.id}" title="حذف">${ICONS.trash}</button>
        </div>
      </div>
    `;
  }

  function bindTaskCardEvents() {
    qsa('[data-action="toggle"]').forEach((b) => b.addEventListener('click', () => toggleDone(b.dataset.id)));
    qsa('[data-action="edit"]').forEach((b) => b.addEventListener('click', () => openTaskModal(b.dataset.id)));
    qsa('[data-action="delete"]').forEach((b) => b.addEventListener('click', () => deleteTask(b.dataset.id)));
  }

  function toggleDone(id) {
    const t = data.tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    persist();
    renderWeekStrip();
    renderTaskListWrap();
  }

  function deleteTask(id) {
    if (!confirm('این وظیفه حذف شود؟')) return;
    data.tasks = data.tasks.filter((t) => t.id !== id);
    persist();
    renderWeekStrip();
    renderTaskListWrap();
  }

  /* ---------------- درگ‌ اند دراپ ---------------- */
  function enableDragReorder() {
    const lists = qsa('.task-list');
    lists.forEach((list) => {
      qsa('.task-card', list).forEach((card) => {
        card.addEventListener('dragstart', () => {
          dragSrcId = card.dataset.id;
          card.classList.add('dragging');
        });
        card.addEventListener('dragend', () => {
          card.classList.remove('dragging');
          qsa('.task-card').forEach((c) => c.classList.remove('drag-over'));
          persistManualOrder();
        });
        card.addEventListener('dragover', (e) => {
          e.preventDefault();
          card.classList.add('drag-over');
        });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          card.classList.remove('drag-over');
          const targetId = card.dataset.id;
          if (targetId === dragSrcId) return;
          const srcEl = qs(`.task-card[data-id="${dragSrcId}"]`, list);
          if (!srcEl) return;
          const cards = qsa('.task-card', list);
          const srcIdx = cards.indexOf(srcEl);
          const tgtIdx = cards.indexOf(card);
          if (srcIdx < tgtIdx) card.after(srcEl); else card.before(srcEl);
        });
      });
    });
  }

  function persistManualOrder() {
    qsa('.task-list').forEach((list) => {
      qsa('.task-card', list).forEach((card, idx) => {
        const t = data.tasks.find((x) => x.id === card.dataset.id);
        if (t) t.order = idx;
      });
    });
    persist();
  }

  /* ==========================================================================
     مودال افزودن/ویرایش وظیفه
     ========================================================================== */
  function openTaskModal(id) {
    editingTaskId = id || null;
    const t = id ? data.tasks.find((x) => x.id === id) : null;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'task-modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet glass">
        <div class="modal-header">
          <h3>${t ? 'ویرایش وظیفه' : 'وظیفه جدید'}</h3>
          <button class="modal-close" id="close-task-modal">${ICONS.x}</button>
        </div>
        <div class="form-group">
          <span class="field-label">عنوان وظیفه</span>
          <input type="text" id="tf-title" placeholder="مثلاً: مطالعه فصل سوم" value="${t ? escapeAttr(t.title) : ''}">
        </div>
        <div class="form-group">
          <span class="field-label">مدت زمان لازم</span>
          <div class="time-input-wrap">
            <input type="number" id="tf-hours" min="0" step="0.25" style="max-width:110px" value="${t ? t.estimateHours : 1}">
            <span class="time-unit">ساعت (مثلاً ۲ یا ۱.۵)</span>
          </div>
        </div>
        <div class="form-group">
          <span class="field-label">میزان اولویت</span>
          <div class="star-picker" id="tf-stars"></div>
        </div>
        <div class="form-group">
          <span class="field-label">دسته‌بندی</span>
          <div class="cat-select-row" id="tf-categories"></div>
        </div>
        <div class="form-group">
          <span class="field-label">روزهای هفته</span>
          <div class="day-picker" id="tf-days"></div>
        </div>
        <div class="modal-actions">
          ${t ? '<button class="btn btn-danger" id="tf-delete">حذف</button>' : ''}
          <button class="btn btn-primary" id="tf-save">${t ? 'ذخیره تغییرات' : 'افزودن وظیفه'}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    let priority = t ? t.priority : 3;
    const starsWrap = el('tf-stars');
    function renderStars() {
      starsWrap.innerHTML = Array.from({ length: 5 }, (_, i) => `
        <button type="button" class="${i < priority ? 'on' : ''}" data-star="${i + 1}">
          <svg viewBox="0 0 24 24"><polygon points="12 2 15 9 22 9.5 16.5 14 18.5 21.5 12 17.5 5.5 21.5 7.5 14 2 9.5 9 9"/></svg>
        </button>
      `).join('');
      qsa('[data-star]', starsWrap).forEach((b) => b.addEventListener('click', () => {
        priority = parseInt(b.dataset.star, 10);
        renderStars();
      }));
    }
    renderStars();

    let selCategory = t ? t.categoryId : 'uncategorized';
    const catWrap = el('tf-categories');
    function renderCats() {
      catWrap.innerHTML = data.categories.map((c) => `
        <div class="cat-select-chip ${selCategory === c.id ? 'active' : ''}" data-cat="${c.id}">
          <span class="dot" style="background:${c.color}"></span>${c.name}
        </div>
      `).join('');
      qsa('[data-cat]', catWrap).forEach((chip) => chip.addEventListener('click', () => {
        selCategory = chip.dataset.cat;
        renderCats();
      }));
    }
    renderCats();

    let selDays = t ? [...t.days] : [new Date().getDay()];
    const dayWrap = el('tf-days');
    function renderDays() {
      dayWrap.innerHTML = WEEK_ORDER.map((d) => `
        <div class="day-toggle ${selDays.includes(d) ? 'on' : ''}" data-day="${d}">${DAY_SHORT[d]}</div>
      `).join('');
      qsa('[data-day]', dayWrap).forEach((d) => d.addEventListener('click', () => {
        const dv = parseInt(d.dataset.day, 10);
        if (selDays.includes(dv)) selDays = selDays.filter((x) => x !== dv);
        else selDays.push(dv);
        renderDays();
      }));
    }
    renderDays();

    el('close-task-modal').addEventListener('click', closeTaskModal);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeTaskModal(); });

    if (t) {
      el('tf-delete').addEventListener('click', () => {
        deleteTask(t.id);
        closeTaskModal();
      });
    }

    el('tf-save').addEventListener('click', () => {
      const title = el('tf-title').value.trim();
      const hours = parseFloat(el('tf-hours').value);
      if (!title) { AuthUI.toast('عنوان وظیفه را وارد کنید', true); return; }
      if (Number.isNaN(hours) || hours < 0) { AuthUI.toast('مدت زمان معتبر وارد کنید', true); return; }
      if (selDays.length === 0) { AuthUI.toast('حداقل یک روز را انتخاب کنید', true); return; }

      if (t) {
        t.title = title;
        t.estimateHours = hours;
        t.priority = priority;
        t.categoryId = selCategory;
        t.days = selDays;
      } else {
        const maxOrder = data.tasks.reduce((m, x) => Math.max(m, x.order || 0), 0);
        data.tasks.push({
          id: Store.taskId(),
          title,
          estimateHours: hours,
          priority,
          categoryId: selCategory,
          days: selDays,
          done: false,
          order: maxOrder + 1,
          createdAt: Date.now(),
        });
      }
      persist();
      closeTaskModal();
      renderWeekStrip();
      renderTaskListWrap();
      if (currentView === 'categories') renderCurrentView();
    });
  }

  function closeTaskModal() {
    const ov = el('task-modal-overlay');
    if (ov) ov.remove();
    editingTaskId = null;
  }

  /* ==========================================================================
     صفحه‌ی دسته‌بندی‌ها
     ========================================================================== */
  function categoriesTemplate() {
    return `
      <div class="page-section">
        <h2 class="section-title">دسته‌بندی‌ها</h2>
        <div id="cat-list"></div>
        <button class="btn btn-primary" id="add-cat-btn" style="margin-top:10px;">${ICONS.plus} افزودن دسته‌بندی</button>
      </div>
    `;
  }

  function afterCategoriesRender() {
    renderCatList();
    el('add-cat-btn').addEventListener('click', openCategoryModal);
  }

  function renderCatList() {
    const wrap = el('cat-list');
    wrap.innerHTML = data.categories.map((c) => {
      const count = data.tasks.filter((t) => t.categoryId === c.id).length;
      return `
        <div class="cat-manage-row glass">
          <span class="dot" style="background:${c.color}"></span>
          <span class="name">${c.name}</span>
          <span class="count">${Jalali.toFaDigits(count)} وظیفه</span>
          ${!c.builtin ? `<button class="task-actions" style="background:none;border:none;cursor:pointer;color:var(--ink-soft);" data-del-cat="${c.id}">${ICONS.trash}</button>` : ''}
        </div>
      `;
    }).join('');
    qsa('[data-del-cat]', wrap).forEach((b) => b.addEventListener('click', () => deleteCategory(b.dataset.delCat)));
  }

  function deleteCategory(id) {
    if (!confirm('این دسته‌بندی حذف شود؟ وظایف آن به «بدون دسته‌بندی» منتقل می‌شوند.')) return;
    data.categories = data.categories.filter((c) => c.id !== id);
    data.tasks.forEach((t) => { if (t.categoryId === id) t.categoryId = 'uncategorized'; });
    persist();
    renderCatList();
  }

  function openCategoryModal() {
    editingCategoryColor = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'cat-modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet glass">
        <div class="modal-header">
          <h3>دسته‌بندی جدید</h3>
          <button class="modal-close" id="close-cat-modal">${ICONS.x}</button>
        </div>
        <div class="form-group">
          <span class="field-label">نام دسته‌بندی</span>
          <input type="text" id="cf-name" placeholder="مثلاً: کار، درس، ورزش">
        </div>
        <div class="form-group">
          <span class="field-label">رنگ</span>
          <div class="color-swatches" id="cf-colors"></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" id="cf-save">افزودن</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const colorsWrap = el('cf-colors');
    function renderColors() {
      colorsWrap.innerHTML = PALETTE.map((c) => `<div class="swatch ${c === editingCategoryColor ? 'active' : ''}" style="background:${c}" data-color="${c}"></div>`).join('');
      qsa('[data-color]', colorsWrap).forEach((sw) => sw.addEventListener('click', () => {
        editingCategoryColor = sw.dataset.color;
        renderColors();
      }));
    }
    renderColors();
    el('close-cat-modal').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    el('cf-save').addEventListener('click', () => {
      const name = el('cf-name').value.trim();
      if (!name) { AuthUI.toast('نام دسته‌بندی را وارد کنید', true); return; }
      data.categories.push({ id: Store.catId(), name, color: editingCategoryColor, builtin: false });
      persist();
      overlay.remove();
      renderCatList();
    });
  }

  /* ==========================================================================
     صفحه‌ی تنظیمات
     ========================================================================== */
  function settingsTemplate() {
    return `
      <div class="page-section">
        <h2 class="section-title">تنظیمات</h2>
        <div class="settings-row glass">
          <div>
            <div class="lbl">حالت تاریک</div>
            <div class="desc">تغییر بین تم روشن و تاریک</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="theme-switch-input">
            <span class="track"></span>
          </label>
        </div>
        <div class="settings-row glass">
          <div>
            <div class="lbl">${escapeHTML(user.displayName)}</div>
            <div class="desc">حساب کاربری فعلی</div>
          </div>
        </div>
        <div class="settings-row glass" style="cursor:pointer;" id="show-secret-row">
          <div>
            <div class="lbl">مشاهده اطلاعات ورود</div>
            <div class="desc">رشته امنیتی و ۱۲ کلمه‌ی حساب شما</div>
          </div>
          ${ICONS.chevron}
        </div>
        <button class="btn btn-danger" id="logout-btn" style="width:100%; margin-top:16px;">خروج از حساب</button>
      </div>
    `;
  }

  function afterSettingsRender() {
    const chk = el('theme-switch-input');
    chk.checked = document.documentElement.getAttribute('data-theme') === 'dark';
    chk.addEventListener('change', () => applyTheme(chk.checked ? 'dark' : 'light'));
    el('logout-btn').addEventListener('click', () => {
      if (confirm('از حساب خارج شوید؟')) AuthUI.logout();
    });
    el('show-secret-row').addEventListener('click', showCredentialsModal);
  }

  function showCredentialsModal() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-sheet glass">
        <div class="modal-header">
          <h3>اطلاعات ورود شما</h3>
          <button class="modal-close" id="close-cred-modal">${ICONS.x}</button>
        </div>
        <span class="field-label">رشته امنیتی</span>
        <div class="secret-box" style="user-select:all;">${user.secret}</div>
        <span class="field-label">۱۲ کلمه</span>
        <div class="word-grid">
          ${user.words.map((w, i) => `<div class="word-chip"><b>${Jalali.toFaDigits(i + 1)}</b>${w}</div>`).join('')}
        </div>
        <div class="warn-box" style="margin-top:14px;">این اطلاعات را با کسی به اشتراک نگذارید. برای ورود مجدد به همین اطلاعات نیاز دارید.</div>
      </div>
    `;
    document.body.appendChild(overlay);
    el('close-cred-modal').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  }

  /* ---------------- ابزارهای کمکی ---------------- */
  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escapeAttr(s) { return escapeHTML(s); }

  return { boot, goView, openTaskModal, toggleTheme };
})();
