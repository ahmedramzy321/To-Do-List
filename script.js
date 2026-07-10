const STORAGE_KEY = "arabicTodoList.tasks.v2";
const STREAK_KEY = "arabicTodoList.streak.v1";
const THEME_KEY = "arabicTodoList.theme.v1";

const state = {
  tasks: [],
  filter: "all",
  sort: "newest",
  search: "",
  editingId: null,
  priority: "medium",
  focusId: null,
  focusLeft: 25 * 60,
  focusInterval: null,
  streak: { count: 0, last: "" },
  openSubtasks: new Set(),
  collapsedGroups: new Set(["done"]),
};

const priorityLabel = { high: "عالية", medium: "متوسطة", low: "هادئة" };
const priorityRank = { high: 3, medium: 2, low: 1 };

const els = {
  form: document.getElementById("taskForm"),
  formOverlay: document.getElementById("formOverlay"),
  formMode: document.getElementById("formMode"),
  formTitle: document.getElementById("formTitle"),
  submit: document.getElementById("submitBtn"),
  title: document.getElementById("taskTitle"),
  details: document.getElementById("taskDetails"),
  date: document.getElementById("taskDate"),
  category: document.getElementById("taskCategory"),
  list: document.getElementById("taskList"),
  empty: document.getElementById("emptyState"),
  emptyMsg: document.getElementById("emptyMsg"),
  search: document.getElementById("searchInput"),
  sort: document.getElementById("sortSelect"),
  total: document.getElementById("totalCount"),
  active: document.getElementById("activeCount"),
  done: document.getElementById("doneCount"),
  overdue: document.getElementById("overdueCount"),
  focusMinutes: document.getElementById("focusMinutes"),
  chipAll: document.getElementById("chipAll"),
  chipToday: document.getElementById("chipToday"),
  chipActive: document.getElementById("chipActive"),
  chipDone: document.getElementById("chipDone"),
  chipOver: document.getElementById("chipOver"),
  progressBar: document.getElementById("progressBar"),
  progressPct: document.getElementById("progressPct"),
  categoryBar: document.getElementById("categoryBar"),
  themeToggle: document.getElementById("themeToggle"),
  streakBadge: document.getElementById("streakBadge"),
  streakCount: document.getElementById("streakCount"),
  focusPanel: document.getElementById("focusPanel"),
  focusTitle: document.getElementById("focusTitle"),
  focusClock: document.getElementById("focusClock"),
};

const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
const todayISO = () => new Date().toISOString().slice(0, 10);
const todayStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const isOverdue = (t) =>
  !!t.dueDate &&
  !t.completed &&
  new Date(`${t.dueDate}T00:00:00`).getTime() < todayStart();

function fmtDate(v) {
  if (!v) return "بدون موعد";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${v}T00:00:00`));
}
function fmtClock(s) {
  const m = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}
function escapeHtml(v) {
  return String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(raw)) {
      state.tasks = raw.map((t) => ({
        subtasks: [],
        focusSeconds: 0,
        ...t,
      }));
    }
    const s = JSON.parse(localStorage.getItem(STREAK_KEY));
    if (s) state.streak = s;
    const theme = localStorage.getItem(THEME_KEY);
    if (theme === "light") document.body.classList.add("light");
    els.themeToggle.textContent = document.body.classList.contains("light")
      ? "☾"
      : "☀︎";
  } catch {
    /* ignore */
  }
}
function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}
function saveStreak() {
  localStorage.setItem(STREAK_KEY, JSON.stringify(state.streak));
}

function getFiltered() {
  const q = state.search.trim().toLowerCase();
  return state.tasks
    .filter((t) => {
      if (state.filter === "active" && t.completed) return false;
      if (state.filter === "completed" && !t.completed) return false;
      if (state.filter === "overdue" && !isOverdue(t)) return false;
      if (state.filter === "today" && t.dueDate !== todayISO()) return false;
      if (!q) return true;
      return [t.title, t.details, t.category]
        .join(" ")
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => {
      if (state.sort === "priority")
        return (
          priorityRank[b.priority] - priorityRank[a.priority] ||
          b.createdAt - a.createdAt
        );
      if (state.sort === "due") {
        const av = a.dueDate
          ? new Date(`${a.dueDate}T00:00:00`).getTime()
          : Number.MAX_SAFE_INTEGER;
        const bv = b.dueDate
          ? new Date(`${b.dueDate}T00:00:00`).getTime()
          : Number.MAX_SAFE_INTEGER;
        return av - bv || b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
}

function updateStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.completed).length;
  const active = total - done;
  const overdue = state.tasks.filter(isOverdue).length;
  const today = state.tasks.filter(
    (t) => t.dueDate === todayISO() && !t.completed,
  ).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const focus = state.tasks.reduce((s, t) => s + (t.focusSeconds || 0), 0);

  els.total.textContent = total;
  els.active.textContent = active;
  els.done.textContent = done;
  els.overdue.textContent = overdue;
  els.focusMinutes.textContent = Math.floor(focus / 60);
  els.progressBar.style.width = pct + "%";
  els.progressPct.textContent = pct + "%";
  els.chipAll.textContent = total;
  els.chipToday.textContent = today;
  els.chipActive.textContent = active;
  els.chipDone.textContent = done;
  els.chipOver.textContent = overdue;

  if (state.streak.count > 0) {
    els.streakBadge.classList.remove("d-none");
    els.streakCount.textContent = state.streak.count;
  } else {
    els.streakBadge.classList.add("d-none");
  }
}

function renderCategories() {
  const set = new Set();
  state.tasks.forEach((t) => t.category && set.add(t.category));
  const cats = [...set];
  if (!cats.length) {
    els.categoryBar.classList.add("d-none");
    return;
  }
  els.categoryBar.classList.remove("d-none");
  els.categoryBar.innerHTML =
    `<span>التصنيفات:</span>` +
    cats
      .map(
        (c) =>
          `<button type="button" data-cat="${escapeHtml(c)}">#${escapeHtml(c)}</button>`,
      )
      .join("");
}

function renderTaskCard(t) {
  const overdue = isOverdue(t);
  const showSubs = state.openSubtasks.has(t.id);
  const subDone = t.subtasks.filter((s) => s.done).length;
  const subPct = t.subtasks.length
    ? Math.round((subDone / t.subtasks.length) * 100)
    : 0;
  const focusing = state.focusId === t.id;

  const details = t.details
    ? `<p class="task-details">${escapeHtml(t.details)}</p>`
    : "";
  const category = t.category
    ? `<span class="meta-pill category">#${escapeHtml(t.category)}</span>`
    : "";
  const focusTime =
    t.focusSeconds > 0
      ? `<span class="meta-pill focus-time">🎯 ${Math.floor(t.focusSeconds / 60)}د</span>`
      : "";
  const subToggle =
    t.subtasks.length > 0
      ? `<button type="button" class="meta-pill sub-toggle" data-action="toggle-subs">☰ ${subDone}/${t.subtasks.length}</button>`
      : "";
  const subprogress =
    t.subtasks.length > 0
      ? `<div class="subprogress"><div style="width:${subPct}%"></div></div>`
      : "";

  const subtasksBlock = showSubs
    ? `
    <div class="subtasks">
      ${t.subtasks
        .map(
          (s) => `
        <div class="subtask-row ${s.done ? "done" : ""}" data-sub-id="${s.id}">
          <button type="button" class="subtask-check ${s.done ? "done" : ""}" data-action="toggle-sub"></button>
          <span class="subtask-text">${escapeHtml(s.text)}</span>
          <button type="button" class="subtask-remove" data-action="remove-sub">×</button>
        </div>
      `,
        )
        .join("")}
      <form class="subtask-add" data-action="add-sub">
        <input type="text" placeholder="أضف خطوة فرعية..." maxlength="80" required>
        <button type="submit">+</button>
      </form>
    </div>
  `
    : "";

  return `
    <article class="task-card priority-${t.priority} ${t.completed ? "completed" : ""} ${focusing ? "focusing" : ""}" data-id="${t.id}">
      <button type="button" class="check-btn" data-action="toggle" aria-label="تبديل"></button>
      <div class="task-body">
        <div class="task-head">
          <h3 class="task-title">${escapeHtml(t.title)}</h3>
          <span class="priority-pip pip-${t.priority}"></span>
        </div>
        ${details}
        <div class="meta-row">
          <span class="meta-pill ${overdue ? "overdue" : ""}">${overdue ? "⚠︎ متأخرة" : "📅"} ${fmtDate(t.dueDate)}</span>
          <span class="meta-pill"><span class="dot pip-${t.priority}"></span> ${priorityLabel[t.priority]}</span>
          ${category}
          ${focusTime}
          ${subToggle}
        </div>
        ${subprogress}
        ${subtasksBlock}
      </div>
      <div class="task-actions">
        <button type="button" class="action-btn focus" data-action="focus" title="جلسة تركيز">🎯</button>
        <button type="button" class="action-btn" data-action="toggle-subs" title="مهام فرعية">☰</button>
        <button type="button" class="action-btn" data-action="edit" title="تعديل">✎</button>
        <button type="button" class="action-btn delete" data-action="delete" title="حذف">×</button>
      </div>
    </article>
  `;
}

const GROUP_DEFS = [
  {
    key: "overdue",
    label: "متأخرة",
    icon: "⚠︎",
    cls: "group-overdue",
    test: (t) => isOverdue(t),
  },
  {
    key: "today",
    label: "اليوم",
    icon: "☀︎",
    cls: "group-today",
    test: (t) => !t.completed && !isOverdue(t) && t.dueDate === todayISO(),
  },
  {
    key: "upcoming",
    label: "قادمة",
    icon: "📅",
    cls: "group-upcoming",
    test: (t) =>
      !t.completed && !isOverdue(t) && t.dueDate && t.dueDate !== todayISO(),
  },
  {
    key: "someday",
    label: "بدون موعد",
    icon: "✦",
    cls: "group-someday",
    test: (t) => !t.completed && !t.dueDate,
  },
  {
    key: "done",
    label: "مكتملة",
    icon: "✓",
    cls: "group-done",
    test: (t) => t.completed,
  },
];

function renderGrouped(tasks) {
  const groups = GROUP_DEFS.map((g) => ({
    ...g,
    items: tasks.filter(g.test),
  })).filter((g) => g.items.length);

  return groups
    .map(
      (g) => `
    <div class="task-group ${g.cls}">
      <button type="button" class="group-header" data-group="${g.key}">
        <span class="group-icon">${g.icon}</span>
        <span class="group-label">${g.label}</span>
        <span class="group-count">${g.items.length}</span>
        <span class="group-caret">˅</span>
      </button>
      <div class="group-items">
        ${g.items.map(renderTaskCard).join("")}
      </div>
    </div>
  `,
    )
    .join("");
}

function render() {
  const tasks = getFiltered();
  const grouping = state.filter === "all" && !state.search.trim();

  els.list.classList.toggle("is-grouped", grouping);
  els.list.innerHTML = grouping
    ? renderGrouped(tasks)
    : tasks.map(renderTaskCard).join("");

  document.querySelectorAll(".group-header").forEach((btn) => {
    const key = btn.dataset.group;
    if (state.collapsedGroups.has(key))
      btn.closest(".task-group").classList.add("collapsed");
  });

  els.empty.classList.toggle("visible", tasks.length === 0);
  els.emptyMsg.textContent =
    state.tasks.length === 0
      ? "أضف أول مهمة تبدأ بها يومك."
      : "جرب تغيير الفلتر أو البحث.";
  updateStats();
  renderCategories();
}

function openForm(task) {
  if (task) {
    state.editingId = task.id;
    els.title.value = task.title;
    els.details.value = task.details || "";
    els.date.value = task.dueDate || "";
    els.category.value = task.category || "";
    setPriority(task.priority);
    els.formMode.textContent = "تعديل";
    els.formTitle.textContent = "عدّل المهمة";
    els.submit.textContent = "حفظ";
  } else {
    resetForm();
    els.formMode.textContent = "جديد";
    els.formTitle.textContent = "أضف مهمة";
    els.submit.textContent = "إضافة";
  }
  els.formOverlay.classList.remove("d-none");
  setTimeout(() => els.title.focus(), 50);
}
function closeForm() {
  els.formOverlay.classList.add("d-none");
  resetForm();
}
function resetForm() {
  state.editingId = null;
  els.form.reset();
  setPriority("medium");
}
function setPriority(p) {
  state.priority = p;
  document.querySelectorAll(".priority-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.priority === p);
  });
}

function submitForm(e) {
  e.preventDefault();
  const title = els.title.value.trim();
  if (!title) return;
  const payload = {
    title,
    details: els.details.value.trim(),
    dueDate: els.date.value,
    priority: state.priority,
    category: els.category.value.trim(),
  };
  if (state.editingId) {
    state.tasks = state.tasks.map((t) =>
      t.id === state.editingId
        ? { ...t, ...payload, updatedAt: Date.now() }
        : t,
    );
  } else {
    const now = Date.now();
    state.tasks.unshift({
      id: uid(),
      completed: false,
      createdAt: now,
      updatedAt: now,
      subtasks: [],
      focusSeconds: 0,
      ...payload,
    });
  }
  saveTasks();
  closeForm();
  render();
}

function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  t.completed = !t.completed;
  t.updatedAt = Date.now();
  if (t.completed) {
    confetti();
    bumpStreak();
  }
  saveTasks();
  render();
}

function bumpStreak() {
  const today = todayISO();
  if (state.streak.last === today) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterdayISO = y.toISOString().slice(0, 10);
  state.streak.count =
    state.streak.last === yesterdayISO ? state.streak.count + 1 : 1;
  state.streak.last = today;
  saveStreak();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter((t) => t.id !== id);
  if (state.editingId === id) resetForm();
  if (state.focusId === id) stopFocus();
  state.openSubtasks.delete(id);
  saveTasks();
  render();
}

function toggleSubtasksPanel(id) {
  if (state.openSubtasks.has(id)) state.openSubtasks.delete(id);
  else state.openSubtasks.add(id);
  render();
}
function addSubtask(taskId, text) {
  const t = state.tasks.find((x) => x.id === taskId);
  if (!t || !text.trim()) return;
  t.subtasks.push({ id: uid(), text: text.trim(), done: false });
  saveTasks();
  render();
}
function toggleSubtask(taskId, subId) {
  const t = state.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const s = t.subtasks.find((s) => s.id === subId);
  if (s) {
    s.done = !s.done;
    saveTasks();
    render();
  }
}
function removeSubtask(taskId, subId) {
  const t = state.tasks.find((x) => x.id === taskId);
  if (!t) return;
  t.subtasks = t.subtasks.filter((s) => s.id !== subId);
  saveTasks();
  render();
}

function startFocus(id) {
  stopFocus();
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  state.focusId = id;
  state.focusLeft = 25 * 60;
  els.focusTitle.textContent = t.title;
  els.focusClock.textContent = fmtClock(state.focusLeft);
  els.focusPanel.classList.remove("d-none");
  state.focusInterval = setInterval(tickFocus, 1000);
  render();
}
function tickFocus() {
  state.focusLeft -= 1;
  if (state.focusLeft <= 0) {
    const t = state.tasks.find((x) => x.id === state.focusId);
    if (t) {
      t.focusSeconds += 25 * 60;
      saveTasks();
    }
    confetti(80);
    stopFocus();
    return;
  }
  els.focusClock.textContent = fmtClock(state.focusLeft);
}
function stopFocus() {
  if (state.focusInterval) clearInterval(state.focusInterval);
  state.focusInterval = null;
  state.focusId = null;
  state.focusLeft = 25 * 60;
  els.focusPanel.classList.add("d-none");
  render();
}

function addSamples() {
  const now = Date.now();
  const samples = [
    {
      id: uid(),
      title: "تصميم واجهة صفحة الهبوط",
      details: "مراجعة الديسكتوب والموبايل قبل التسليم.",
      dueDate: todayISO(),
      priority: "high",
      category: "عمل",
      completed: false,
      createdAt: now,
      updatedAt: now,
      focusSeconds: 0,
      subtasks: [
        { id: uid(), text: "قسم الهيرو", done: true },
        { id: uid(), text: "قسم الأسعار", done: false },
      ],
    },
    {
      id: uid(),
      title: "قراءة 30 صفحة",
      details: "من كتاب Deep Work.",
      dueDate: "",
      priority: "medium",
      category: "شخصي",
      completed: false,
      createdAt: now - 1,
      updatedAt: now - 1,
      focusSeconds: 0,
      subtasks: [],
    },
    {
      id: uid(),
      title: "تمرين رياضي",
      details: "",
      dueDate: "",
      priority: "low",
      category: "صحة",
      completed: false,
      createdAt: now - 2,
      updatedAt: now - 2,
      focusSeconds: 0,
      subtasks: [],
    },
  ];
  state.tasks = [...samples, ...state.tasks];
  saveTasks();
  render();
}

function clearDone() {
  state.tasks = state.tasks.filter((t) => !t.completed);
  saveTasks();
  render();
}
function clearAll() {
  if (!state.tasks.length) return;
  if (!window.confirm("هتحذف كل المهام. متأكد؟")) return;
  state.tasks = [];
  resetForm();
  saveTasks();
  render();
}

function confetti(count = 40) {
  const colors = ["#b7f24a", "#ff3d8b", "#6ecbff", "#ffcc4a", "#4ade80"];
  for (let i = 0; i < count; i++) {
    const p = document.createElement("div");
    p.className = "confetti-piece";
    p.style.left = Math.random() * 100 + "vw";
    p.style.top = "-20px";
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    p.style.animationDelay = Math.random() * 0.2 + "s";
    p.style.animationDuration = 0.8 + Math.random() * 0.8 + "s";
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 2000);
  }
}

els.form.addEventListener("submit", submitForm);
document.getElementById("closeFormBtn").addEventListener("click", closeForm);
document.getElementById("cancelBtn").addEventListener("click", closeForm);
els.formOverlay.addEventListener("click", (e) => {
  if (e.target === els.formOverlay) closeForm();
});
document
  .getElementById("openFormBtn")
  .addEventListener("click", () => openForm());
document
  .getElementById("heroAddBtn")
  .addEventListener("click", () => openForm());
document.getElementById("fabAdd").addEventListener("click", () => openForm());
document.getElementById("sampleBtn").addEventListener("click", addSamples);
document.getElementById("clearDoneBtn").addEventListener("click", clearDone);
document.getElementById("clearAllBtn").addEventListener("click", clearAll);

document.querySelectorAll(".priority-btn").forEach((b) => {
  b.addEventListener("click", () => setPriority(b.dataset.priority));
});

document.querySelectorAll(".filter-btn").forEach((b) => {
  b.addEventListener("click", () => {
    document
      .querySelectorAll(".filter-btn")
      .forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    state.filter = b.dataset.filter;
    render();
  });
});

els.search.addEventListener("input", (e) => {
  state.search = e.target.value;
  render();
});
els.sort.addEventListener("change", (e) => {
  state.sort = e.target.value;
  render();
});

els.categoryBar.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cat]");
  if (!b) return;
  els.search.value = b.dataset.cat;
  state.search = b.dataset.cat;
  render();
});

els.list.addEventListener("click", (e) => {
  const header = e.target.closest(".group-header");
  if (!header) return;
  const key = header.dataset.group;
  const group = header.closest(".task-group");
  if (state.collapsedGroups.has(key)) state.collapsedGroups.delete(key);
  else state.collapsedGroups.add(key);
  group.classList.toggle("collapsed");
});

els.list.addEventListener("click", (e) => {
  const card = e.target.closest(".task-card");
  if (!card) return;
  const id = card.dataset.id;
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;

  if (action === "toggle") toggleTask(id);
  else if (action === "delete") deleteTask(id);
  else if (action === "edit") openForm(task);
  else if (action === "focus") startFocus(id);
  else if (action === "toggle-subs") toggleSubtasksPanel(id);
  else if (action === "toggle-sub") {
    const subId = e.target.closest("[data-sub-id]").dataset.subId;
    toggleSubtask(id, subId);
  } else if (action === "remove-sub") {
    const subId = e.target.closest("[data-sub-id]").dataset.subId;
    removeSubtask(id, subId);
  }
});

els.list.addEventListener("submit", (e) => {
  const form = e.target.closest('form[data-action="add-sub"]');
  if (!form) return;
  e.preventDefault();
  const card = form.closest(".task-card");
  const input = form.querySelector("input");
  addSubtask(card.dataset.id, input.value);
});

document.getElementById("focusStop").addEventListener("click", stopFocus);
document.getElementById("focusExtend").addEventListener("click", () => {
  state.focusLeft += 5 * 60;
  els.focusClock.textContent = fmtClock(state.focusLeft);
});

els.themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("light");
  const isLight = document.body.classList.contains("light");
  localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
  els.themeToggle.textContent = isLight ? "☾" : "☀︎";
});

window.addEventListener("keydown", (e) => {
  const tag = e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") {
    if (e.key === "Escape" && !els.formOverlay.classList.contains("d-none"))
      closeForm();
    return;
  }
  if (e.key === "n" || e.key === "N") {
    e.preventDefault();
    openForm();
  }
  if (e.key === "/") {
    e.preventDefault();
    els.search.focus();
  }
  if (e.key === "Escape" && !els.formOverlay.classList.contains("d-none"))
    closeForm();
});

load();
render();
