// ===== Util =====
const $ = (q) => document.querySelector(q);

const KEY = "expense_app_v1";
const moneyID = (n) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}

function monthISO(dateISO) {
  return (dateISO || "").slice(0, 7);
}

function parseAmount(input) {
  // menerima "50.000", "50000", "50,000" -> 50000
  const cleaned = String(input).replace(/[^\d]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

// ===== Data =====
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function save(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

let items = load();

// ===== UI refs =====
const form = $("#formTx");
const elDate = $("#date");
const elType = $("#type");
const elCat = $("#category");
const elNote = $("#note");
const elAmt = $("#amount");

const elList = $("#list");
const elQ = $("#q");
const elFilterType = $("#filterType");
const elFilterMonth = $("#filterMonth");

const elIncome = $("#sumIncome");
const elExpense = $("#sumExpense");
const elBalance = $("#sumBalance");
const elCount = $("#pillCount");

const btnReset = $("#btnReset");
const btnClear = $("#btnClear");
const btnExport = $("#btnExport");
const btnExportCSV = $("#btnExportCSV");
const fileImport = $("#fileImport");

const btnInstall = $("#btnInstall");
let deferredPrompt = null;

// ===== PWA install prompt =====
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  btnInstall.hidden = false;
});

btnInstall?.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.hidden = true;
});

// ===== Service Worker =====
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

// ===== Defaults =====
elDate.value = todayISO();
elFilterMonth.value = monthISO(todayISO());

// ===== Render =====
function computeSummary(list) {
  let income = 0, expense = 0;
  for (const it of list) {
    if (it.type === "income") income += it.amount;
    else expense += it.amount;
  }
  return { income, expense, balance: income - expense };
}

function getFiltered() {
  const q = elQ.value.trim().toLowerCase();
  const fType = elFilterType.value;
  const fMonth = elFilterMonth.value;

  return items
    .filter(it => (fType === "all" ? true : it.type === fType))
    .filter(it => (fMonth ? monthISO(it.date) === fMonth : true))
    .filter(it => {
      if (!q) return true;
      return (it.category || "").toLowerCase().includes(q) || (it.note || "").toLowerCase().includes(q);
    })
    .sort((a,b) => (b.date.localeCompare(a.date) || b.createdAt - a.createdAt));
}

function render() {
  const filtered = getFiltered();
  const { income, expense, balance } = computeSummary(filtered);

  elIncome.textContent = moneyID(income);
  elExpense.textContent = moneyID(expense);
  elBalance.textContent = moneyID(balance);
  elCount.textContent = `${filtered.length} transaksi`;

  elList.innerHTML = "";
  if (filtered.length === 0) {
    const li = document.createElement("li");
    li.className = "item";
    li.innerHTML = `<div>
      <div style="font-weight:750">Belum ada data</div>
      <div class="meta">Tambah transaksi pertama kamu di atas.</div>
    </div>`;
    elList.appendChild(li);
    return;
  }

  for (const it of filtered) {
    const li = document.createElement("li");
    li.className = "item";

    const amtClass = it.type === "income" ? "income" : "expense";
    const sign = it.type === "income" ? "+" : "-";

    li.innerHTML = `
      <div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap">
          <div style="font-weight:800">${escapeHtml(it.category)}</div>
          <span class="tag">${it.type === "income" ? "Pemasukan" : "Pengeluaran"}</span>
        </div>
        <div class="meta">
          <span>${it.date}</span>
          ${it.note ? `<span>•</span><span>${escapeHtml(it.note)}</span>` : ""}
        </div>
      </div>

      <div>
        <div class="amount ${amtClass}">${sign} ${moneyID(it.amount)}</div>
        <div class="item-actions">
          <button class="iconbtn" data-act="edit" data-id="${it.id}">Edit</button>
          <button class="iconbtn" data-act="del" data-id="${it.id}">Hapus</button>
        </div>
      </div>
    `;
    elList.appendChild(li);
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ===== Events =====
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const date = elDate.value || todayISO();
  const type = elType.value;
  const category = elCat.value.trim();
  const note = elNote.value.trim();
  const amount = parseAmount(elAmt.value);

  if (!category || amount <= 0) return;

  const tx = { id: uid(), date, type, category, note, amount, createdAt: Date.now() };
  items.push(tx);
  save(items);

  elCat.value = "";
  elNote.value = "";
  elAmt.value = "";
  elCat.focus();
  render();
});

btnReset.addEventListener("click", () => {
  elDate.value = todayISO();
  elType.value = "expense";
  elCat.value = "";
  elNote.value = "";
  elAmt.value = "";
  elCat.focus();
});

elQ.addEventListener("input", render);
elFilterType.addEventListener("change", render);
elFilterMonth.addEventListener("change", render);

elList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  const id = btn.dataset.id;
  const idx = items.findIndex(x => x.id === id);
  if (idx < 0) return;

  if (act === "del") {
    if (!confirm("Hapus transaksi ini?")) return;
    items.splice(idx, 1);
    save(items);
    render();
  }

  if (act === "edit") {
    const it = items[idx];
    const newDate = prompt("Tanggal (YYYY-MM-DD):", it.date) || it.date;
    const newType = prompt("Jenis (income/expense):", it.type) || it.type;
    const newCat = prompt("Kategori:", it.category) || it.category;
    const newNote = prompt("Catatan (boleh kosong):", it.note || "") ?? it.note;
    const newAmtRaw = prompt("Nominal (angka):", String(it.amount)) || String(it.amount);

    const newAmt = parseAmount(newAmtRaw);
    if (!newCat.trim() || newAmt <= 0) return;

    items[idx] = { ...it, date: newDate, type: (newType === "income" ? "income" : "expense"), category: newCat.trim(), note: (newNote || "").trim(), amount: newAmt };
    save(items);
    render();
  }
});

btnClear.addEventListener("click", () => {
  if (!confirm("Hapus SEMUA data? Ini tidak bisa dibatalkan.")) return;
  items = [];
  save(items);
  render();
});

// ===== Export / Import =====
btnExport.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  download(url, `pengeluaran-backup-${todayISO()}.json`);
  URL.revokeObjectURL(url);
});

$("#btnExportCSV").addEventListener("click", () => {
  const header = ["id","date","type","category","note","amount","createdAt"];
  const lines = [header.join(",")];
  for (const it of items) {
    const row = [
      it.id,
      it.date,
      it.type,
      csvSafe(it.category),
      csvSafe(it.note || ""),
      it.amount,
      it.createdAt
    ];
    lines.push(row.join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  download(url, `pengeluaran-${todayISO()}.csv`);
  URL.revokeObjectURL(url);
});

fileImport.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error("Format tidak valid.");
    // gabung, tapi pastikan punya id
    const fixed = data.map(it => ({
      id: it.id || uid(),
      date: it.date || todayISO(),
      type: it.type === "income" ? "income" : "expense",
      category: String(it.category || "Tanpa kategori").slice(0,32),
      note: String(it.note || "").slice(0,60),
      amount: Number(it.amount) || 0,
      createdAt: Number(it.createdAt) || Date.now()
    })).filter(it => it.amount > 0);

    items = fixed;
    save(items);
    render();
    alert("Import sukses.");
  } catch {
    alert("Import gagal. Pastikan file JSON export dari aplikasi ini.");
  } finally {
    fileImport.value = "";
  }
});

function download(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function csvSafe(s){
  const t = String(s).replaceAll('"','""');
  return `"${t}"`;
}

// init
render();
