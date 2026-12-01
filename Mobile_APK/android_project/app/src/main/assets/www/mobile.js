/* Mobile Expense Manager - LocalStorage DB + Touch Swipe Gestures */

const STORE_KEY = "edarat_al_nafaqat_mobile_v1";
const DEF_CATS = [
  { id: 1, name_ar: "أكل وشرب", name_en: "Food & Drinks", color: "#059669" },
  { id: 2, name_ar: "مواصلات", name_en: "Transport", color: "#2563EB" },
  { id: 3, name_ar: "فواتير", name_en: "Bills", color: "#D97706" },
  { id: 4, name_ar: "تسوق", name_en: "Shopping", color: "#7C3AED" },
  { id: 5, name_ar: "صحة", name_en: "Health", color: "#E11D48" },
  { id: 6, name_ar: "أخرى", name_en: "Other", color: "#64748B" },
];

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function loadDb() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { lang: "ar", theme: "light", password: "", categories: DEF_CATS, budgets: {}, expenses: [], income: [], savedItems: [] };
}

let db = loadDb();
const saveDb = () => localStorage.setItem(STORE_KEY, JSON.stringify(db));

let curMonth = new Date().toISOString().slice(0, 7);
let curPage = 0;
let anMode = "monthly";

const fmt = (n) => Math.round(n).toLocaleString();
const isAr = () => db.lang !== "en";

function toast(msg, bg = "#059669") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.style.background = bg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2000);
}

function shiftMonth(mk, d) {
  let [y, m] = mk.split("-").map(Number);
  m += d;
  while (m > 12) { m -= 12; y++; }
  while (m < 1) { m += 12; y--; }
  return `${y}-${String(m).padStart(2, "0")}`;
}

function switchPage(idx) {
  curPage = Math.max(0, Math.min(3, idx));
  document.querySelectorAll(".m-page").forEach((p, i) => p.classList.toggle("active", i === curPage));
  document.querySelectorAll(".m-nav-btn").forEach((b, i) => b.classList.toggle("active", i === curPage));
  if (curPage === 2) renderAnalysis();
}

function renderAll() {
  document.documentElement.lang = db.lang;
  document.documentElement.dir = isAr() ? "rtl" : "ltr";
  document.documentElement.setAttribute("data-theme", db.theme);
  document.getElementById("m-lang-btn").textContent = isAr() ? "EN" : "عربي";
  document.getElementById("m-theme-btn").textContent = db.theme === "dark" ? "☀️" : "🌙";
  document.getElementById("m-title").textContent = isAr() ? "إدارة النفقات" : "Expense Manager";

  const [y, m] = curMonth.split("-").map(Number);
  document.getElementById("m-month-lbl").textContent = `${(isAr() ? MONTHS_AR : MONTHS_EN)[m - 1]} ${y}`;

  const base = Number(db.budgets[curMonth] || 0);
  const exps = db.expenses.filter((e) => e.date.startsWith(curMonth));
  const incs = db.income.filter((i) => i.date.startsWith(curMonth));
  const extra = incs.reduce((a, b) => a + b.amount, 0);
  const spent = exps.reduce((a, b) => a + b.amount, 0);
  const avail = base + extra;
  const rem = avail - spent;

  document.getElementById("w-rem-val").textContent = fmt(rem);
  document.getElementById("w-base-val").textContent = fmt(base);
  document.getElementById("w-extra-val").textContent = fmt(extra);
  document.getElementById("w-spent-val").textContent = fmt(spent);

  const moodEl = document.getElementById("w-mood-badge");
  if (avail <= 0) moodEl.textContent = isAr() ? "💡 حدد الميزانية" : "💡 Set Budget";
  else if (rem / avail >= 0.7) moodEl.textContent = isAr() ? "😎 ممتاز" : "😎 Great";
  else if (rem / avail >= 0.35) moodEl.textContent = isAr() ? "😊 جيد" : "😊 Good";
  else if (rem / avail >= 0.1) moodEl.textContent = isAr() ? "😬 انتبه" : "😬 Careful";
  else moodEl.textContent = isAr() ? "😱 تجاوزت الحد" : "😱 Over";

  // Recent combined list
  const combined = [
    ...exps.map((e) => ({ ...e, kind: "exp" })),
    ...incs.map((i) => ({ ...i, kind: "inc", item: i.source })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  document.getElementById("m-recent-list").innerHTML = combined.slice(0, 15).map(txCardHtml).join("") || `<p style="text-align:center;color:var(--muted);padding:20px">${isAr() ? "لا توجد عمليات" : "No transactions"}</p>`;

  renderLog();
  renderCats();
  if (curPage === 2) renderAnalysis();
}

function txCardHtml(t) {
  const cat = db.categories.find((c) => c.id === t.catId);
  const catName = cat ? (isAr() ? cat.name_ar : cat.name_en) : "";
  return `<div class="tx-card">
    <div class="tx-left">
      <span class="tx-title">${t.item}</span>
      <span class="tx-meta">${t.date}${catName ? " • " + catName : ""}</span>
    </div>
    <div class="tx-right">
      <span class="tx-amt ${t.kind === "inc" ? "inc" : ""}">${t.kind === "inc" ? "+" : "-"}${fmt(t.amount)}</span>
      <button class="tx-act" onclick="editTx('${t.kind}', ${t.id})">✏️</button>
      <button class="tx-act" onclick="delTx('${t.kind}', ${t.id})">🗑️</button>
    </div>
  </div>`;
}

function renderLog() {
  const q = document.getElementById("m-search").value.trim().toLowerCase();
  const cf = document.getElementById("m-cat-filter");
  const prev = cf.value;
  cf.innerHTML = `<option value="">${isAr() ? "كل الأقسام" : "All"}</option>` + db.categories.map((c) => `<option value="${c.id}">${isAr() ? c.name_ar : c.name_en}</option>`).join("");
  cf.value = prev;

  const list = [
    ...db.expenses.filter((e) => e.date.startsWith(curMonth)).map((e) => ({ ...e, kind: "exp" })),
    ...db.income.filter((i) => i.date.startsWith(curMonth)).map((i) => ({ ...i, kind: "inc", item: i.source })),
  ]
    .filter((x) => (!q || x.item.toLowerCase().includes(q)) && (!cf.value || String(x.catId) === cf.value))
    .sort((a, b) => b.date.localeCompare(a.date));

  document.getElementById("m-all-list").innerHTML = list.map(txCardHtml).join("");
}

function renderAnalysis() {
  document.querySelectorAll(".m-seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === anMode));
  let exps = db.expenses;
  let incs = db.income;
  let base = 0;
  if (anMode === "weekly") {
    const end = new Date();
    const start = new Date(); start.setDate(end.getDate() - 6);
    const sStr = start.toISOString().slice(0, 10), eStr = end.toISOString().slice(0, 10);
    exps = exps.filter((e) => e.date >= sStr && e.date <= eStr);
    incs = incs.filter((i) => i.date >= sStr && i.date <= eStr);
  } else if (anMode === "monthly") {
    exps = exps.filter((e) => e.date.startsWith(curMonth));
    incs = incs.filter((i) => i.date.startsWith(curMonth));
    base = Number(db.budgets[curMonth] || 0);
  } else {
    const yr = curMonth.slice(0, 4);
    exps = exps.filter((e) => e.date.startsWith(yr));
    incs = incs.filter((i) => i.date.startsWith(yr));
    Object.keys(db.budgets).forEach((k) => { if (k.startsWith(yr)) base += Number(db.budgets[k] || 0); });
  }
  const spent = exps.reduce((a, b) => a + b.amount, 0);
  const extra = incs.reduce((a, b) => a + b.amount, 0);
  document.getElementById("m-an-summary").innerHTML = `
    <div class="m-an-card"><small>${isAr() ? "المتاح" : "Available"}</small><strong>${fmt(base + extra)}</strong></div>
    <div class="m-an-card"><small>${isAr() ? "إضافي" : "Extra"}</small><strong>${fmt(extra)}</strong></div>
    <div class="m-an-card"><small>${isAr() ? "المصروف" : "Spent"}</small><strong>${fmt(spent)}</strong></div>
    <div class="m-an-card"><small>${isAr() ? "المتبقي" : "Remaining"}</small><strong>${fmt(base + extra - spent)}</strong></div>
  `;

  // Category bars
  const byCat = {};
  exps.forEach((e) => { byCat[e.catId] = (byCat[e.catId] || 0) + e.amount; });
  const tot = spent || 1;
  document.getElementById("m-cat-bars").innerHTML = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([cid, val]) => {
      const c = db.categories.find((x) => String(x.id) === String(cid)) || { name_ar: "أخرى", name_en: "Other", color: "#64748B" };
      const pct = ((val / tot) * 100).toFixed(0);
      return `<div style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;font-size:12px"><span>${isAr() ? c.name_ar : c.name_en}</span><strong>${fmt(val)} (${pct}%)</strong></div>
        <div style="height:7px;background:var(--bg);border-radius:99px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${c.color}"></div></div>
      </div>`;
    })
    .join("") || `<p style="color:var(--muted);font-size:12px">${isAr() ? "لا توجد بيانات" : "No data"}</p>`;
}

function renderCats() {
  document.getElementById("m-cats-list").innerHTML = db.categories
    .map((c) => `<div class="tx-card">
      <div class="tx-left"><span class="tx-title"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c.color};margin-inline-end:6px"></span>${isAr() ? c.name_ar : c.name_en}</span></div>
      <button class="tx-act" onclick="delCat(${c.id})">🗑️</button>
    </div>`)
    .join("");
}

function openSheet(title, html) {
  document.getElementById("m-sheet-title").textContent = title;
  document.getElementById("m-sheet-body").innerHTML = html;
  document.getElementById("m-sheet-bg").classList.remove("hidden");
}
const closeSheet = () => document.getElementById("m-sheet-bg").classList.add("hidden");

function openAddExpenseSheet(existing = null) {
  const chips = db.savedItems.slice(0, 6).map((s) => `<button type="button" class="m-chip" onclick="document.getElementById('sh-item').value='${s.name}'">${s.name}</button>`).join("");
  const catOpts = db.categories.map((c) => `<option value="${c.id}" ${existing && existing.catId === c.id ? "selected" : ""}>${isAr() ? c.name_ar : c.name_en}</option>`).join("");
  openSheet(existing ? (isAr() ? "تعديل مصروف" : "Edit Expense") : (isAr() ? "إضافة مصروف" : "Add Expense"), `
    <div class="m-chips">${chips}</div>
    <div class="m-fg"><label>${isAr() ? "البند / الحاجة" : "Item"}</label><input id="sh-item" value="${existing ? existing.item : ""}"/></div>
    <div class="m-fg"><label>${isAr() ? "القسم" : "Category"}</label><select id="sh-cat">${catOpts}</select></div>
    <div class="m-fg"><label>${isAr() ? "المبلغ" : "Amount"}</label><input type="number" id="sh-amt" value="${existing ? existing.amount : ""}"/></div>
    <div class="m-fg"><label>${isAr() ? "التاريخ" : "Date"}</label><input type="date" id="sh-date" value="${existing ? existing.date : new Date().toISOString().slice(0, 10)}"/></div>
    <button class="m-btn m-btn-primary" id="sh-save">${isAr() ? "حفظ" : "Save"}</button>
  `);
  document.getElementById("sh-save").onclick = () => {
    const item = document.getElementById("sh-item").value.trim();
    const catId = Number(document.getElementById("sh-cat").value);
    const amount = parseFloat(document.getElementById("sh-amt").value);
    const date = document.getElementById("sh-date").value;
    if (!item || !(amount > 0)) return;
    if (existing) {
      Object.assign(existing, { item, catId, amount, date });
    } else {
      db.expenses.push({ id: Date.now(), item, catId, amount, date });
      if (!db.savedItems.some((s) => s.name.toLowerCase() === item.toLowerCase()))
        db.savedItems.unshift({ name: item, catId, lastAmount: amount });
    }
    saveDb(); closeSheet(); renderAll(); toast(isAr() ? "تم الحفظ!" : "Saved!");
  };
}

window.editTx = (kind, id) => {
  if (kind === "exp") openAddExpenseSheet(db.expenses.find((e) => e.id === id));
};
window.delTx = (kind, id) => {
  if (kind === "exp") db.expenses = db.expenses.filter((e) => e.id !== id);
  else db.income = db.income.filter((i) => i.id !== id);
  saveDb(); renderAll(); toast(isAr() ? "تم الحذف" : "Deleted", "#e11d48");
};
window.delCat = (id) => {
  db.categories = db.categories.filter((c) => c.id !== id);
  saveDb(); renderAll();
};

// Swipe Gestures between pages
let touchX = 0;
const pagesEl = document.getElementById("m-pages");
pagesEl.addEventListener("touchstart", (e) => { touchX = e.changedTouches[0].screenX; }, { passive: true });
pagesEl.addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].screenX - touchX;
  if (Math.abs(dx) > 65) {
    const dir = isAr() ? (dx > 0 ? 1 : -1) : (dx < 0 ? 1 : -1);
    switchPage(curPage + dir);
  }
}, { passive: true });

// Bind UI
document.querySelectorAll(".m-nav-btn").forEach((b) => (b.onclick = () => switchPage(Number(b.dataset.page))));
document.getElementById("m-fab").onclick = () => openAddExpenseSheet();
document.getElementById("m-sheet-bg").onclick = (e) => { if (e.target.id === "m-sheet-bg") closeSheet(); };
document.getElementById("m-prev-m").onclick = () => { curMonth = shiftMonth(curMonth, -1); renderAll(); };
document.getElementById("m-next-m").onclick = () => { curMonth = shiftMonth(curMonth, 1); renderAll(); };
document.getElementById("m-lang-btn").onclick = () => { db.lang = isAr() ? "en" : "ar"; saveDb(); renderAll(); };
document.getElementById("m-theme-btn").onclick = () => { db.theme = db.theme === "dark" ? "light" : "dark"; saveDb(); renderAll(); };
document.getElementById("m-search").oninput = renderLog;
document.getElementById("m-cat-filter").onchange = renderLog;
document.querySelectorAll(".m-seg-btn").forEach((b) => (b.onclick = () => { anMode = b.dataset.mode; renderAnalysis(); }));

document.getElementById("m-btn-set-budget").onclick = () => {
  openSheet(isAr() ? "تحديد ميزانية الشهر" : "Set Monthly Budget", `
    <div class="m-fg"><label>${isAr() ? "المبلغ الأساسي" : "Base Budget"}</label><input type="number" id="sh-bud" value="${db.budgets[curMonth] || 0}"/></div>
    <button class="m-btn m-btn-primary" id="sh-bud-save">${isAr() ? "حفظ" : "Save"}</button>
  `);
  document.getElementById("sh-bud-save").onclick = () => {
    db.budgets[curMonth] = Math.max(0, parseFloat(document.getElementById("sh-bud").value) || 0);
    saveDb(); closeSheet(); renderAll(); toast(isAr() ? "تم حفظ الميزانية" : "Budget saved!");
  };
};

document.getElementById("m-btn-add-money").onclick = () => {
  openSheet(isAr() ? "إضافة مال للشهر" : "Add Money", `
    <div class="m-fg"><label>${isAr() ? "المصدر" : "Source"}</label><input id="sh-src"/></div>
    <div class="m-fg"><label>${isAr() ? "المبلغ" : "Amount"}</label><input type="number" id="sh-inc-amt"/></div>
    <div class="m-fg"><label>${isAr() ? "التاريخ" : "Date"}</label><input type="date" id="sh-inc-date" value="${new Date().toISOString().slice(0, 10)}"/></div>
    <button class="m-btn m-btn-success" id="sh-inc-save">${isAr() ? "إضافة" : "Add"}</button>
  `);
  document.getElementById("sh-inc-save").onclick = () => {
    const source = document.getElementById("sh-src").value.trim();
    const amount = parseFloat(document.getElementById("sh-inc-amt").value);
    const date = document.getElementById("sh-inc-date").value;
    if (!source || !(amount > 0)) return;
    db.income.push({ id: Date.now(), source, amount, date });
    saveDb(); closeSheet(); renderAll(); toast(isAr() ? "تم إضافة المال!" : "Money added!");
  };
};

document.getElementById("m-add-cat-btn").onclick = () => {
  const name = document.getElementById("m-cat-name").value.trim();
  const color = document.getElementById("m-cat-col").value;
  if (!name) return;
  db.categories.push({ id: Date.now(), name_ar: name, name_en: name, color });
  document.getElementById("m-cat-name").value = "";
  saveDb(); renderAll();
};

document.getElementById("m-pw-btn").onclick = () => {
  openSheet(isAr() ? "كلمة السر" : "Password", `
    <div class="m-fg"><label>${isAr() ? "كلمة سر جديدة (اتركها فارغة للإلغاء)" : "New Password (empty to remove)"}</label><input type="password" id="sh-pw"/></div>
    <button class="m-btn m-btn-primary" id="sh-pw-save">${isAr() ? "حفظ" : "Save"}</button>
  `);
  document.getElementById("sh-pw-save").onclick = () => {
    db.password = document.getElementById("sh-pw").value;
    saveDb(); closeSheet(); toast(isAr() ? "تم التحديث" : "Updated");
  };
};

document.getElementById("m-bak-json").onclick = () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "edarat_nafaqat_backup.json";
  a.click();
};
document.getElementById("m-imp-json").onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try { db = JSON.parse(r.result); saveDb(); renderAll(); toast(isAr() ? "تم الاستيراد!" : "Imported!"); } catch {}
  };
  r.readAsText(f);
};

if (db.password) {
  document.getElementById("m-lock").classList.remove("hidden");
  document.getElementById("m-btn-unlock").onclick = () => {
    if (document.getElementById("m-lock-pw").value === db.password) {
      document.getElementById("m-lock").classList.add("hidden");
    } else {
      document.getElementById("m-lock-err").textContent = isAr() ? "كلمة السر خطأ" : "Wrong password";
    }
  };
}

renderAll();
