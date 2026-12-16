/* =========================================================
   REMEDIAL DENGAN KODE — siswa cukup memasukkan kode dari guru
   - Soal dibaca dari kode_paket/<kode> (dibuat di halaman Kode Soal guru)
   - Jawaban dikirim ke kode_hasil/<id> berupa huruf per butir ("B", "AC")
   - Kunci ada di kode_kunci dan TIDAK dibaca halaman ini
   - Tampilan mengikuti remedial.html (css/ujian.css)
========================================================= */

import { db } from './firebase.js';

window.__ujianJalan = true;

const KEY = 'remedial-kode-v2';
const HURUF = 'ABCDEFGHIJ';
const MENIT_BAWAAN = 30;

const $ = id => document.getElementById(id);
const panel = $('panel');
const ng = $('ng');
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = id => $(id)?.classList.remove('hidden');
const hide = id => $(id)?.classList.add('hidden');
const CEK = `<svg viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

// Soal dari DOCX berupa HTML: buang elemen/atribut berbahaya
function bersih(html) {
  const d = new DOMParser().parseFromString('<body>' + String(html ?? ''), 'text/html');
  d.querySelectorAll('script,style,iframe,object,embed,link,meta,form').forEach(e => e.remove());
  d.body.querySelectorAll('*').forEach(e => [...e.attributes].forEach(a => {
    const n = a.name.toLowerCase(), v = a.value.trim().toLowerCase();
    if (n.startsWith('on') || (['href', 'src'].includes(n) && v.startsWith('javascript:'))) e.removeAttribute(a.name);
  }));
  return d.body.innerHTML;
}

async function bacaDoc(path) {
  const r = db.doc(path);
  if (typeof r.get === 'function') return r.get();
  const [{ default: app }, { getFirestore, doc, getDoc }] = await Promise.all([
    import('./firebase.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]);
  return getDoc(doc(getFirestore(app), ...path.split('/')));
}

/* ---------- Model jawaban ---------- */

const kosongJawab = q => (q.t === 'pgk' ? [] : null);
const terjawab = (q, a) => (q.t === 'pgk' ? a.length > 0 : a !== null);
const baru = list => ({ cur: 0, ans: list.map(kosongJawab), flag: list.map(() => false), done: false, saved: false });
const keHuruf = (q, a) => (q.t === 'pgk' ? a.map(i => HURUF[i]).join('') : a === null ? '' : HURUF[a]);
const idHasil = (kode, kelas, nama) => [kode, kelas, nama].join('_').toLowerCase().replace(/[^a-z0-9]+/g, '-');

let S = null, P = null, Q = [], state = baru([]);
let endAt = 0, tick = null, running = false, pelanggaran = 0;
let mengirim = false, timerUlang = null;

/* ---------- Penyimpanan lokal & timer ---------- */

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      S, endAt, ans: state.ans, flag: state.flag, cur: state.cur,
      done: state.done, otomatis: !!state.otomatis, pelanggaran
    }));
  } catch (e) { console.warn('Sesi tidak dapat disimpan:', e); }
}
const clearSave = () => { try { localStorage.removeItem(KEY); } catch {} };

function fmtT(s) {
  return Math.floor(s / 3600) + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

const sudahDiingatkan = new Set();

function pengingat(teks) {
  document.querySelectorAll('.pengingat-waktu').forEach(e => e.remove());
  const el = document.createElement('div');
  el.className = 'pengingat-waktu';
  el.setAttribute('role', 'status');
  el.textContent = teks;
  el.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:9999;' +
    'background:#b45309;color:#fff;padding:10px 18px;border-radius:12px;font:600 14px Poppins,sans-serif;' +
    'box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:90vw;text-align:center';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

function tickFn() {
  const sisa = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  $('tv').textContent = fmtT(sisa);
  $('tmr').className = 'timer' + (sisa <= 300 ? ' crit' : sisa <= 600 ? ' warn' : '');

  [[600, 'Sisa waktu 10 menit.'], [300, 'Sisa waktu 5 menit.'], [60, 'Sisa waktu 1 menit! Segera kumpulkan.']].forEach(([b, t]) => {
    if (sisa <= b && sisa > 0 && !sudahDiingatkan.has(b)) {
      sudahDiingatkan.add(b);
      if (sisa > b - 30) pengingat(t);
    }
  });

  if (sisa <= 0) { hide('mo'); state.otomatis = true; selesai(); }
}

function startTimer(resume) {
  if (!resume) endAt = Date.now() + S.menit * 60 * 1000;
  running = true;
  save();
  clearInterval(tick);
  tick = setInterval(tickFn, 250);
  tickFn();
}

/* ---------- Event halaman ---------- */

function sheet(open) {
  $('side').classList.toggle('open', open);
  $('scrim').classList.toggle('on', open);
}

$('qs').onclick = () => sheet(!$('side').classList.contains('open'));
$('scrim').onclick = () => sheet(false);
$('okb').onclick = () => { hide('intro'); startTimer(); };
$('bs').onclick = () => submit();

addEventListener('beforeunload', e => { if (running) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (running && document.hidden) { pelanggaran++; save(); } });
addEventListener('online', () => { if (S && state.done && !state.saved) kirim(); });

addEventListener('keydown', e => {
  if (!running) return;
  if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) { e.preventDefault(); return; }
  if (document.querySelector('.mo:not(.hidden)') || !Q.length) return;

  const k = HURUF.toLowerCase().indexOf(e.key.toLowerCase());
  if (e.key.length === 1 && k >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (k < Q[state.cur].opts.length) pilih(k);
    return;
  }
  if (['radio', 'checkbox'].includes(document.activeElement?.type)) return;
  if (e.key === 'ArrowRight' && state.cur < Q.length - 1) { state.cur++; render(); }
  if (e.key === 'ArrowLeft' && state.cur > 0) { state.cur--; render(); }
});

/* =========================================================
   LAYAR: pesan, masuk kode
========================================================= */

function statusMuat(teks) {
  $('sub').textContent = teks;
  panel.innerHTML = `<p class="muat">${esc(teks)}</p>`;
}

function tampilPesan(pesan, judul, ulang) {
  running = false;
  clearInterval(tick);
  sheet(false);
  ['side', 'tmr', 'qs', 'intro', 'mo'].forEach(hide);
  $('ttl').textContent = 'Remedial';
  $('sub').textContent = '';
  panel.innerHTML = `
    <div class="gate">
      <h2>${esc(judul)}</h2>
      <p>${esc(pesan)}</p>
      <div class="acts2">${ulang ? '<button class="bp" id="ulang" type="button">Coba lagi</button>' : ''}</div>
    </div>`;
  if (ulang) $('ulang').onclick = () => location.reload();
}

function tampilGate() {
  running = false;
  clearInterval(tick);
  S = P = null; Q = [];
  sheet(false);
  ['side', 'tmr', 'qs', 'intro', 'mo'].forEach(hide);
  $('ttl').textContent = 'Remedial';
  $('sub').textContent = 'Masukkan kode dari gurumu, lalu isi nama dan kelas.';

  panel.innerHTML = `
    <div class="gate kd">
      <h2>Masukkan kode remedial</h2>
      <p>Kode terdiri dari 6 huruf/angka dan diberikan oleh gurumu.</p>
      <form id="fm" autocomplete="off">
        <label for="kode">Kode soal</label>
        <input id="kode" type="text" maxlength="6" autocapitalize="characters" placeholder="ABC234">
        <label for="nm">Nama lengkap</label>
        <input id="nm" type="text">
        <label for="kl">Kelas</label>
        <input id="kl" type="text" maxlength="8" autocapitalize="characters" placeholder="Contoh: VII A">
        <p class="gerr" id="ge" hidden></p>
        <div class="acts2"><button class="bp" id="go" type="submit">Mulai</button></div>
      </form>
    </div>`;

  $('fm').onsubmit = e => { e.preventDefault(); masuk(); };
  $('kl').oninput = e => {
    const el = e.target, p = el.selectionStart;
    el.value = el.value.toUpperCase();
    el.setSelectionRange(p, p);
  };
  $('kode').focus();
}

function galatGate(teks) {
  const e = $('ge');
  if (!e) return;
  e.textContent = teks;
  e.hidden = !teks;
}

async function masuk() {
  const kode = $('kode').value.trim().toUpperCase();
  const nama = $('nm').value.trim().replace(/\s+/g, ' ');
  const kelasMentah = $('kl').value.trim().replace(/\s+/g, ' ');
  galatGate('');
  if (!kode || !nama || !kelasMentah) return galatGate('Isi kode, nama, dan kelas.');

  // Kelas: angka Romawi (VII, VIII, IX) + huruf rombel, semuanya huruf besar
  const m = /^(VIII|VII|IX)\s?([A-Z])$/.exec(kelasMentah);
  if (!m) return galatGate('Kelas harus angka Romawi dengan huruf besar, contoh: VII A, VIII B, atau IX A.');
  const kelas = m[1] + ' ' + m[2];

  $('go').disabled = true;
  $('go').textContent = 'Memeriksa kode...';

  try {
    const snap = await bacaDoc('kode_paket/' + kode);
    if (!snap.exists()) throw new Error('Kode tidak ditemukan. Periksa lagi.');
    const p = snap.data();
    if (!p.aktif) throw new Error('Kode ini sudah ditutup oleh guru.');
    if (!Array.isArray(p.soal) || !p.soal.length) throw new Error('Soal untuk kode ini belum siap. Hubungi guru.');

    const menit = Math.round(Number(p.durasi));
    S = { kode, nama, kelas, id: idHasil(kode, kelas, nama), judul: p.judul || 'Remedial',
          menit: menit > 0 ? menit : MENIT_BAWAAN };
    P = p;
    siapUjian();
    show('intro');
  } catch (e) {
    console.error(e);
    galatGate(e.code || /terhubung|network|offline/i.test(e.message)
      ? 'Tidak dapat terhubung ke server. Periksa koneksi internet.' : e.message);
    if ($('go')) { $('go').disabled = false; $('go').textContent = 'Mulai'; }
  }
}

/* ---------- Menyiapkan tampilan ujian ---------- */

function siapUjian(saved) {
  Q = P.soal.map(s => ({ q: s.q, opts: s.opts || [], t: s.ganda ? 'pgk' : 'pg' }));
  state = baru(Q);

  ng.innerHTML = '';
  Q.forEach((q, i) => {
    const b = document.createElement('button');
    b.className = 'nc';
    b.textContent = i + 1;
    b.setAttribute('aria-label', 'Soal ' + (i + 1));
    b.onclick = () => { state.cur = i; render(); sheet(false); };
    ng.appendChild(b);
  });

  $('ttl').textContent = S.judul;
  $('sub').textContent = Q.length + ' soal · waktu ' + S.menit + ' menit. Jawaban bisa diubah sebelum dikumpulkan.';
  $('wn').textContent = S.nama;
  $('wk').textContent = 'Kelas ' + S.kelas;
  $('im').textContent = S.judul;
  $('ik').textContent = S.kelas;
  $('ir').textContent = S.nama;
  $('ip').textContent = S.menit + ' menit';
  $('jq').textContent = Q.length;
  $('dm').textContent = S.menit;
  $('tv').textContent = fmtT(S.menit * 60);
  $('tmr').className = 'timer';
  show('side'); show('tmr'); show('qs');

  if (saved) {
    state.ans = saved.ans;
    state.cur = Math.min(Math.max(0, saved.cur || 0), Q.length - 1);
    if (Array.isArray(saved.flag) && saved.flag.length === Q.length) state.flag = saved.flag;
    pelanggaran = Number(saved.pelanggaran) || 0;
    endAt = saved.endAt;
    if (saved.done || Date.now() >= endAt) {
      state.otomatis = !saved.done || !!saved.otomatis;
      selesai();
      return;
    }
    startTimer(true);
  }
  render();
}

/* ---------- Navigasi & tampilan soal ---------- */

function upd() {
  const n = Q.filter((q, i) => terjawab(q, state.ans[i])).length;
  const f = state.flag.filter(Boolean).length;
  $('pf').style.width = Math.round(n / Q.length * 100) + '%';
  $('pl').textContent = n + ' dari ' + Q.length + ' soal terjawab' + (f ? ' · ' + f + ' ditandai' : '');
  ng.querySelectorAll('.nc').forEach((b, i) => {
    b.classList.toggle('a', terjawab(Q[i], state.ans[i]));
    b.classList.toggle('f', state.flag[i]);
    b.classList.toggle('cur', i === state.cur && !state.done);
  });
}

function pilih(k) {
  const el = panel.querySelectorAll('input[name=o]')[k];
  if (!el) return;
  el.checked = Q[state.cur].t === 'pgk' ? !el.checked : true;
  el.dispatchEvent(new Event('change'));
}

function question() {
  const i = state.cur, q = Q[i], a = state.ans[i], flagged = state.flag[i];
  const tipe = q.t === 'pgk' ? 'checkbox' : 'radio';
  const polos = !/<[a-z][\s\S]*>/i.test(q.q);   // soal tempel teks: pertahankan baris baru

  panel.innerHTML = `
    <div class="card">
      <div class="qh">
        <span class="qn">Soal ${i + 1} <small>dari ${Q.length}</small></span>
        <button type="button" class="flag ${flagged ? 'on' : ''}" id="fl" role="switch" aria-checked="${flagged}">
          <span class="sw"><i></i></span>
          <span id="flt">${flagged ? 'Ditandai ragu-ragu' : 'Tandai ragu-ragu'}</span>
        </button>
      </div>

      <div class="qt"${polos ? ' style="white-space:pre-wrap"' : ''}>${bersih(q.q)}</div>
      ${q.t === 'pgk' ? '<p class="petunjuk">Pilih semua jawaban yang benar.</p>' : ''}

      <fieldset>
        <legend class="sr">Pilihan jawaban</legend>
        ${q.opts.map((o, k) => {
          const on = q.t === 'pgk' ? a.includes(k) : a === k;
          return `
          <label class="opt ${on ? 'sel' : ''}">
            <input type="${tipe}" name="o" value="${k}" ${on ? 'checked' : ''}>
            <span class="ol">${q.t === 'pgk' ? (on ? '✓' : '') : HURUF[k]}</span>
            <span>${bersih(o)}</span>
          </label>`;
        }).join('')}
      </fieldset>

      <div class="nb">
        <button class="bg" id="pv" ${i ? '' : 'disabled'}>Sebelumnya</button>
        <button class="bp" id="nx">${i === Q.length - 1 ? 'Ke ringkasan' : 'Berikutnya'}</button>
      </div>
    </div>`;

  panel.querySelectorAll('input[name=o]').forEach(input => {
    input.onchange = () => {
      state.ans[i] = q.t === 'pgk'
        ? [...panel.querySelectorAll('input[name=o]:checked')].map(x => Number(x.value)).sort((x, y) => x - y)
        : Number(input.value);
      upd();
      save();
      panel.querySelectorAll('.opt').forEach((label, k) => {
        const on = q.t === 'pgk' ? state.ans[i].includes(k) : state.ans[i] === k;
        label.classList.toggle('sel', on);
        if (q.t === 'pgk') label.querySelector('.ol').textContent = on ? '✓' : '';
      });
    };
  });

  $('fl').onclick = () => {
    state.flag[i] = !state.flag[i];
    const on = state.flag[i];
    $('fl').classList.toggle('on', on);
    $('fl').setAttribute('aria-checked', on);
    $('flt').textContent = on ? 'Ditandai ragu-ragu' : 'Tandai ragu-ragu';
    upd();
    save();
  };
  $('pv').onclick = () => { state.cur--; render(); };
  $('nx').onclick = () => { if (i === Q.length - 1) submit(); else { state.cur++; render(); } };
}

function render() {
  if (state.done) return;
  question();
  upd();
  if (running) save();
  panel.scrollTo({ top: 0 });
}

/* ---------- Konfirmasi & pengumpulan ---------- */

function confirmBox(pesan, callback) {
  $('mjudul').textContent = 'Kumpulkan jawaban?';
  $('mm').textContent = pesan;
  show('mo');
  const off = () => { hide('mo'); $('yes').onclick = $('no').onclick = null; };
  $('yes').onclick = () => { off(); callback(); };
  $('no').onclick = off;
}

function submit() {
  if (!running) return;
  const kosong = Q.filter((q, i) => !terjawab(q, state.ans[i])).length;
  const ragu = state.flag.filter(Boolean).length;
  const info = [];
  if (kosong) info.push('masih ada ' + kosong + ' soal belum dijawab');
  if (ragu) info.push(ragu + ' soal ditandai ragu-ragu');
  confirmBox(
    info.length ? 'Perhatian: ' + info.join(' dan ') + '. Tetap kumpulkan jawaban?'
      : 'Semua soal sudah dijawab. Kumpulkan sekarang? Jawaban tidak bisa diubah lagi.',
    selesai);
}

function selesai() {
  if (state.done && !running) return;
  clearInterval(tick);
  running = false;
  state.done = true;
  sheet(false);
  ['tmr', 'side', 'qs', 'mo'].forEach(hide);
  save();

  panel.innerHTML = `
    <div class="gate">
      <div class="logo">${CEK}</div>
      <h2>Mengirim jawaban...</h2>
      <p>Jangan tutup halaman ini sampai jawabanmu terkirim.</p>
      <div class="sv note"></div>
      <div class="acts2"><button class="bp hidden" id="rt" type="button">Kirim ulang</button></div>
    </div>`;
  $('rt').onclick = kirim;
  kirim();
}

function setSv(kind, teks, ulang) {
  document.querySelectorAll('.sv').forEach(e => { e.className = 'sv note ' + kind; e.textContent = teks; });
  $('rt')?.classList.toggle('hidden', !ulang);
}

function jadwalkanUlang() {
  clearTimeout(timerUlang);
  timerUlang = setTimeout(() => { if (S && state.done && !state.saved) kirim(); }, 20000);
}

async function kirim() {
  if (mengirim) return;
  mengirim = true;
  clearTimeout(timerUlang);
  setSv('', 'Menyimpan jawaban...');

  const durasi = Math.max(0, Math.min(S.menit * 60,
    Math.round((Date.now() - (endAt - S.menit * 60000)) / 1000)));

  try {
    await db.doc('kode_hasil/' + S.id).set({
      kode: S.kode, nama: S.nama, kelas: S.kelas,
      jawaban: Q.map((q, i) => keHuruf(q, state.ans[i])),   // "B", "AC", atau "" bila kosong
      waktu: Date.now(),
      durasi,
      pelanggaran,
      status: state.otomatis ? 'waktu-habis' : 'selesai'
    });

    state.saved = true;
    clearSave();
    $('ttl').textContent = 'Remedial';
    $('sub').textContent = '';
    panel.innerHTML = `
      <div class="gate">
        <div class="logo">${CEK}</div>
        <h2>Jawaban terkirim</h2>
        <p>Terima kasih, ${esc(S.nama)}. Nilai akan disampaikan oleh gurumu. Halaman ini boleh ditutup.</p>
      </div>`;
  } catch (e) {
    console.error('Gagal mengirim jawaban:', e);
    setSv('err', 'Jawaban belum terkirim ke server. Mencoba lagi otomatis; periksa internet bila masih gagal.', true);
    jadwalkanUlang();
  }
  mengirim = false;
}

/* ---------- Memulai ---------- */

async function mulai() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}

  // Lanjutkan sesi yang terputus (halaman dimuat ulang)
  if (d && d.S && d.S.kode && Array.isArray(d.ans)) {
    statusMuat('Melanjutkan remedial...');
    try {
      const snap = await bacaDoc('kode_paket/' + d.S.kode);
      const p = snap.exists() ? snap.data() : null;
      if (!p || !Array.isArray(p.soal) || p.soal.length !== d.ans.length) {
        clearSave();
        return tampilGate();
      }
      S = d.S; P = p;
      return siapUjian(d);
    } catch (e) {
      console.error(e);
      return tampilPesan('Tidak dapat terhubung ke server. Jawabanmu masih tersimpan di perangkat ini. Periksa internet lalu coba lagi.',
        'Gagal melanjutkan', true);
    }
  }

  tampilGate();
}

mulai().catch(e => {
  console.error('Gagal memulai remedial:', e);
  tampilPesan(e.message || 'Terjadi kesalahan saat memulai.', 'Remedial belum dapat dimulai', true);
});