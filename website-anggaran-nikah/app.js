// ===== ISI BAGIAN INI (lihat PANDUAN.md). Kosong = mode lokal, data hanya di perangkat ini. =====
const FIREBASE_CONFIG = { apiKey: "AIzaSyARvlC9H9HnlsC2PxBn1REzN0aq1AVM_Sk", authDomain: "management-b300a.firebaseapp.com", projectId: "management-b300a", storageBucket: "management-b300a.firebasestorage.app", messagingSenderId: "645097772843", appId: "1:645097772843:web:82cdac2d6a5666c631176e" };

/*calc*/
const SOURCES = ['Zaidan','Nadzifah','Ortu Zaidan','Ortu Nadzifah','Lainnya'];
function calc(items, today) {
  const set = items.find(x => x.id === 'settings') || {};
  const date = set.date || '2032-12', rate = Number(set.rate ?? 5);
  const [y, m] = date.split('-').map(Number);
  const months = Math.max(0, (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()));
  const factor = Math.pow(1 + rate / 100, months / 12);
  const sum = a => a.reduce((t, x) => t + (Number(x.amount) || 0), 0);
  const pays = items.filter(x => x.type === 'bayar'), saves = items.filter(x => x.type === 'setor');
  const pos = items.filter(x => x.type === 'pos').map(p => {
    const mine = pays.filter(b => b.posId === p.id);
    const bill = sum(mine), paid = sum(mine.filter(b => b.paid));
    // tagihan vendor adalah harga nyata, jadi tidak diinflasi
    return { ...p, inflated: Math.round((Number(p.amount) || 0) * factor), bill, paid,
      projected: Math.max(Math.round((Number(p.amount) || 0) * factor), bill) };
  });
  const orphan = sum(pays.filter(b => !pos.some(p => p.id === b.posId)));
  const target = pos.reduce((t, p) => t + p.projected, 0) + orphan;
  const saved = sum(saves), paid = sum(pays.filter(b => b.paid));
  const gap = Math.max(0, target - saved);
  return { date, rate, months, pos, pays, saves, target, saved, paid, cash: saved - paid, gap,
    perMonth: Math.ceil(gap / Math.max(1, months)),
    bySource: SOURCES.map(s => [s, sum(saves.filter(x => x.source === s))]) };
}
/*endcalc*/

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rp = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const DEFAULT_POS = ['Mahar','Seserahan','Cincin','KUA & administrasi','Gedung / tenda','Katering','Dekorasi','Busana & rias','Dokumentasi','Undangan','Souvenir','MC & hiburan','Dana cadangan'];
let items = [], tab = 'Ringkasan', editing = null, store;

const fail = e => alert('Gagal menyimpan: ' + e.message);
const save = (id, data) => store.set(id || crypto.randomUUID(), data).catch(fail);

function localStore(onData) {
  const KEY = 'nikah-v1';
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  const push = () => onData(Object.entries(data).map(([id, d]) => ({ ...d, id })));
  const commit = async () => { localStorage.setItem(KEY, JSON.stringify(data)); push(); };
  push();
  return { set: (id, d) => { data[id] = d; return commit(); }, del: id => { delete data[id]; return commit(); } };
}

async function cloudStore(onData) {
  const base = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  const [A, U, F] = await Promise.all(['app','auth','firestore'].map(n => import(base + n + '.js')));
  const app = A.initializeApp(FIREBASE_CONFIG), auth = U.getAuth(app), db = F.getFirestore(app);
  $('#login').onclick = () => U.signInWithPopup(auth, new U.GoogleAuthProvider()).catch(e => alert(e.message));
  let stop;
  U.onAuthStateChanged(auth, user => {
    stop?.(); $('#login').hidden = !!user; $('#app').hidden = true;
    if (!user) { $('#status').textContent = 'Masuk untuk melihat data kalian.'; return; }
    stop = F.onSnapshot(F.collection(db, 'nikah'),
      s => { $('#status').textContent = user.email; onData(s.docs.map(d => ({ ...d.data(), id: d.id }))); },
      e => { $('#app').hidden = true; $('#status').textContent = e.code === 'permission-denied'
        ? `Akun ${user.email} belum diberi akses.` : 'Gagal memuat: ' + e.message; });
  });
  return { set: (id, d) => F.setDoc(F.doc(db, 'nikah', id), d), del: id => F.deleteDoc(F.doc(db, 'nikah', id)) };
}

const field = (label, html) => `<label>${label}${html}</label>`;
const money = (name, v) => field('Nominal (Rp)', `<input name="${name}" type="number" min="0" step="1" inputmode="numeric" required value="${esc(v)}"><small class="hint"></small>`);
const options = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const sources = sel => field('Sumber dana', `<select name="source">${options(SOURCES.map(s => [s, s]), sel)}</select>`);
const actions = id => `<div><button class="ghost" data-edit="${esc(id)}">Ubah</button> <button class="ghost" data-del="${esc(id)}" aria-label="Hapus">✕</button></div>`;
const form = (type, title, body) => `<section><h2>${editing ? 'Ubah' : 'Tambah'} ${title}</h2><form data-type="${type}">${body}
  <p><button>Simpan</button> ${editing ? '<button type="button" class="ghost" data-cancel>Batal</button>' : ''}</p></form></section>`;
const bar = (a, b) => `<div class="bar"><i style="width:${b ? Math.min(100, a / b * 100) : 0}%"></i></div>`;

const views = {
  Ringkasan(c) {
    const due = c.pays.filter(b => !b.paid).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
    return `<section><h2>Terkumpul</h2><div class="big">${rp(c.saved)}</div>${bar(c.saved, c.target)}
      <div>dari target ${rp(c.target)} · kurang ${rp(c.gap)}</div>
      <p><b>${rp(c.perMonth)} / bulan</b> selama ${c.months} bulan lagi.</p>
      <div>Sudah dibayar ke vendor: ${rp(c.paid)}<br>Sisa kas: <span class="${c.cash < 0 ? 'late' : ''}">${rp(c.cash)}</span></div></section>
      <section><h2>Patungan</h2>${c.bySource.map(([s, v]) => `<div class="row"><span>${s}</span><b>${rp(v)}</b></div>`).join('')}</section>
      <section><h2>Jatuh tempo terdekat</h2>${due.map(b => `<div class="row"><span>${esc(b.name)}<small class="${b.date < todayISO() ? 'late' : ''}">${esc(b.date)}${b.date < todayISO() ? ' · lewat!' : ''}</small></span><b>${rp(b.amount)}</b></div>`).join('') || 'Belum ada tagihan.'}</section>
      <section><h2>Pengaturan</h2><form data-type="settings">
      ${field('Bulan pernikahan', `<input name="date" type="month" required value="${esc(c.date)}">`)}
      ${field('Perkiraan inflasi per tahun (%)', `<input name="rate" type="number" min="0" max="30" step="0.1" required value="${c.rate}">`)}
      <p><button>Simpan</button></p></form></section>`;
  },
  Anggaran(c, e) {
    return `<section><h2>Pos anggaran</h2>${c.pos.length ? '' : '<p><button data-seed>Isi pos standar akad + resepsi</button></p>'}
      ${c.pos.map(p => `<div class="row"><div style="flex:1"><b>${esc(p.name)}</b>
        <small>Harga sekarang ${rp(p.amount)} → proyeksi ${rp(p.projected)}</small>
        <small class="${p.bill > p.inflated && p.amount > 0 ? 'late' : ''}">Tagihan vendor ${rp(p.bill)} · dibayar ${rp(p.paid)}</small>${bar(p.paid, p.projected)}</div>${actions(p.id)}</div>`).join('')}</section>
      ${form('pos', 'pos', field('Nama pos', `<input name="name" required value="${esc(e.name)}">`) + money('amount', e.amount) + '<small>Isi dengan harga hari ini; inflasi dihitung otomatis.</small>')}`;
  },
  Vendor(c, e) {
    if (!c.pos.length) return '<section>Buat pos anggaran dulu di tab Anggaran.</section>';
    return `<section><h2>DP &amp; pelunasan</h2>${[...c.pays].sort((a, b) => a.date.localeCompare(b.date)).map(b => `<div class="row">
        <label style="margin:0"><input type="checkbox" data-paid="${esc(b.id)}" ${b.paid ? 'checked' : ''} aria-label="Sudah dibayar"></label>
        <span style="flex:1">${esc(b.name)}<small>${esc(c.pos.find(p => p.id === b.posId)?.name || 'Pos terhapus')}</small>
        <small class="${!b.paid && b.date < todayISO() ? 'late' : ''}">${esc(b.date)} · ${b.paid ? 'lunas' : 'belum dibayar'}</small></span><b>${rp(b.amount)}</b>${actions(b.id)}</div>`).join('') || 'Belum ada.'}</section>
      ${form('bayar', 'pembayaran', field('Vendor / keterangan', `<input name="name" required placeholder="DP katering Bu Sari" value="${esc(e.name)}">`)
        + field('Pos', `<select name="posId">${options(c.pos.map(p => [p.id, p.name]), e.posId)}</select>`)
        + money('amount', e.amount) + field('Jatuh tempo', `<input name="date" type="date" required value="${esc(e.date || todayISO())}">`)
        + field('', `<input name="paid" type="checkbox" ${e.paid ? 'checked' : ''}> Sudah dibayar`))}`;
  },
  Tabungan(c, e) {
    return `${form('setor', 'setoran', money('amount', e.amount) + sources(e.source)
        + field('Tanggal', `<input name="date" type="date" required value="${esc(e.date || todayISO())}">`)
        + '<small>Kalau ortu membayar vendor langsung, catat juga sebagai setoran supaya kas tidak minus.</small>')}
      <section><h2>Riwayat setoran</h2>${[...c.saves].sort((a, b) => b.date.localeCompare(a.date)).map(s => `<div class="row">
        <span style="flex:1">${esc(s.source)}<small>${esc(s.date)}</small></span><b>${rp(s.amount)}</b>${actions(s.id)}</div>`).join('') || 'Belum ada.'}</section>`;
  },
};

const ICONS = { Ringkasan: '🏠', Anggaran: '📋', Vendor: '🤝', Tabungan: '💰' };
let dirty = false; // ada ketikan yang belum disimpan
function render() {
  dirty = false;
  $('#app').hidden = false;
  $('nav').innerHTML = Object.keys(views).map(t => `<button data-tab="${t}" aria-current="${t === tab}"><span aria-hidden="true">${ICONS[t]}</span>${t}</button>`).join('');
  $('#view').innerHTML = views[tab](calc(items, new Date()), items.find(x => x.id === editing) || {});
}

document.addEventListener('click', ev => {
  const d = (ev.target.closest('button') || ev.target).dataset;
  if (d.tab) { tab = d.tab; editing = null; render(); }
  if (d.edit) { editing = d.edit; render(); $('#view form').scrollIntoView(); }
  if ('cancel' in d) { editing = null; render(); }
  if (d.del && confirm('Hapus data ini?')) { if (editing === d.del) editing = null; store.del(d.del).catch(fail); }
  if ('seed' in d) DEFAULT_POS.forEach((name, i) => save('pos-' + i, { type: 'pos', name, amount: 0 }));
});
document.addEventListener('input', ev => {
  if (ev.target.closest('form')) dirty = true;
  const hint = ev.target.parentElement.querySelector('.hint');
  if (hint) hint.textContent = ev.target.value ? rp(ev.target.value) : '';
});
document.addEventListener('change', ev => {
  const id = ev.target.dataset.paid;
  if (!id) return;
  const { id: _, ...d } = items.find(x => x.id === id);
  save(id, { ...d, paid: ev.target.checked });
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  const f = ev.target, type = f.dataset.type, data = { type, ...Object.fromEntries(new FormData(f)) };
  if ('amount' in data) data.amount = Number(data.amount);
  if (type === 'bayar') data.paid = f.paid.checked;
  const id = type === 'settings' ? 'settings' : editing;
  editing = null; dirty = false;
  save(id, data);
  render();
});

function onData(next) {
  items = next;
  // jangan hapus ketikan saat pasangan menyimpan sesuatu
  if (dirty && !$('#app').hidden) return;
  render();
}

(async () => {
  try {
    if (FIREBASE_CONFIG) store = await cloudStore(onData);
    else { $('#status').textContent = 'Mode lokal: data hanya tersimpan di perangkat ini.'; store = localStore(onData); }
  } catch (e) { $('#status').textContent = 'Gagal memuat: ' + e.message; }
})();
