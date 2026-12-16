// Kode Soal Remedial (guru): kode_paket (soal), kode_kunci (kunci)
// Soal diambil dari Bank Soal (banksoal.js): koleksi "paketGuru" -> dokumen DOCX di Google Drive
// Nilai siswa ditampilkan di halaman terpisah (nilaikode.js)
const KOLEKSI_BANK = "paketGuru"; // sama dengan KOLEKSI_PAKET di banksoal.js
const KUNCI_NAMA = "kw_nama_guru"; // sama dengan banksoal.js

const HURUF = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const kodeAcak = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), n => HURUF[n % 32]).join("");

const judulPaket = p =>
  [p.jenis, p.nama || p.mapel, p.kelas].filter(Boolean).join(" ") || p.judul || p.id;

// Nama guru yang disimpan banksoal.js di localStorage
const namaGuru = () => {
  try { return (localStorage.getItem(KUNCI_NAMA) || "").trim().toLowerCase(); } catch { return ""; }
};

const tanggal = ms => ms
  ? new Date(ms).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "";

const GAYA = `
.ks-grid{display:grid;grid-template-columns:2fr 1fr;gap:14px}
.ks-lbl{display:block;font-size:12px;font-weight:600;margin:14px 0 6px;opacity:.75;text-transform:uppercase;letter-spacing:.04em}
.ks-in{width:100%;min-width:0;padding:11px 14px;border-radius:10px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit}
.ks-hint{margin:8px 0 0;font-size:13px;opacity:.7}
.ks-aksi{display:flex;gap:8px;flex-wrap:wrap}
.ks-btn{padding:10px 18px;border-radius:10px;border:1px solid rgba(128,128,128,.45);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;width:auto;margin:0}
.ks-btn:hover{background:rgba(128,128,128,.12)}
.ks-btn.p{background:linear-gradient(135deg,#4f6ef0,#8b5cf6);border-color:transparent;color:#fff}
.ks-btn.p:hover{filter:brightness(1.08);background:linear-gradient(135deg,#4f6ef0,#8b5cf6)}
.ks-btn.d{color:#c0392b}
.ks-btn:disabled{opacity:.55;cursor:wait}
.ks-submit{margin-top:18px}
.ks-link{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:18px;padding:12px 14px;border-radius:12px;background:rgba(99,102,241,.1);font-size:13px}
.ks-link div{min-width:0;flex:1 1 220px}
.ks-link small{display:block;opacity:.7;margin-bottom:2px}
.ks-link a{word-break:break-all}
.ks-judul{display:flex;align-items:center;gap:10px;margin:24px 0 12px}
.ks-judul .t{margin:0}
.ks-n{padding:2px 10px;border-radius:999px;background:rgba(128,128,128,.18);font-size:12px;font-weight:700}
.ks-kode{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center}
.ks-kode code{font:800 32px/1 monospace;letter-spacing:.14em}
.ks-tag{display:inline-block;padding:3px 12px;border-radius:999px;font-size:12px;font-weight:700}
.ks-tag.on{background:rgba(22,163,74,.16);color:#16a34a}
.ks-tag.off{background:rgba(128,128,128,.2)}
.ks-nama{margin:12px 0 4px;font-weight:600}
.ks-meta{display:flex;gap:6px 18px;flex-wrap:wrap;margin:0 0 14px;font-size:13px;opacity:.75}
.ks-kosong{padding:26px 16px;text-align:center;opacity:.7}
@media(max-width:600px){.ks-grid{grid-template-columns:1fr}.ks-btn{flex:1}.ks-kode code{font-size:26px}}
`;

function muatMammoth() {
  if (typeof mammoth !== "undefined") return Promise.resolve();
  return new Promise((ok, gagal) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js";
    s.onload = ok;
    s.onerror = () => gagal(new Error("Library Mammoth gagal dimuat."));
    document.head.appendChild(s);
  });
}

// Menyeragamkan satu butir soal (nama field bisa bermacam-macam)
function petakSoal(b) {
  const o = b.opts || b.opsi || b.pilihan || [b.a || b.A, b.b || b.B, b.c || b.C, b.d || b.D, b.e || b.E];
  const k = b.correct ?? b.kunci ?? b.jawaban ?? "";
  return {
    q: String(b.q || b.pertanyaan || b.teks || b.soal || ""),
    opts: (Array.isArray(o) ? o : Object.keys(o).sort().map(x => o[x])).filter(Boolean).map(String),
    kunci: [].concat(k).map(x => typeof x === "number" ? "ABCDE"[x] : String(x))
      .join("").toUpperCase().replace(/[^A-E]/g, "").split("").sort().join("")
  };
}

// Unduh DOCX dari Drive lewat storage.js, ubah ke HTML dengan Mammoth, lalu parse dengan parser.js
async function bacaDokumen(p) {
  let storage, parser;
  try {
    [storage, parser] = await Promise.all([import("./storage.js"), import("./parser.js")]);
  } catch {
    throw new Error("Berkas storage.js dan parser.js belum ada di folder js/.");
  }
  await muatMammoth();
  const buffer = await storage.ambilDokumen(p);
  const hasil = await mammoth.convertToHtml({ arrayBuffer: buffer });
  return parser.parseSoalBaru(hasil.value).map(petakSoal);
}

export function buatKodeSoal({ $, esc, toast, db }) {
  const data = { bank: [], paket: [] };
  let mulai = false, sibuk = false;

  function pasangGaya() {
    if (document.getElementById("ks-gaya")) return;
    const s = document.createElement("style");
    s.id = "ks-gaya";
    s.textContent = GAYA;
    document.head.appendChild(s);
  }

  function dengar() {
    mulai = true;
    [["bank", KOLEKSI_BANK], ["paket", "kode_paket"]]
      .forEach(([k, col]) => db.collection(col).onSnapshot(
        s => { data[k] = s.docs.map(d => ({ id: d.id, ...d.data() })); if ($("ks")) gambar(); },
        e => toast("Gagal memuat " + col + ": " + e.message, true)
      ));
  }

  async function simpan(ops) {
    const batch = db.batch();
    ops.forEach(([path, d]) => batch.set(path, d, { merge: true }));
    await batch.commit();
  }

  async function salin(teks, pesan) {
    try {
      await navigator.clipboard.writeText(teks);
      toast(pesan);
    } catch {
      toast("Tidak dapat menyalin. Salin manual: " + teks, true);
    }
  }

  async function buatKode() {
    if (sibuk) return;
    const p = data.bank.find(x => x.id === $("ksPaket").value);
    if (!p) return toast("Pilih paket soal dari Bank Soal", true);

    const judul = $("ksJudul").value.trim() || judulPaket(p);
    const durasi = Number($("ksDurasi").value);
    if (!judul || !(durasi > 0)) return toast("Isi judul dan durasi", true);

    sibuk = true;
    $("ksBuat").disabled = true;
    $("ksBuat").textContent = "Membaca soal...";

    let semua = [];
    try {
      semua = await bacaDokumen(p);
    } catch (e) {
      console.error(e);
      sibuk = false;
      gambar();
      return toast("Gagal membaca dokumen: " + e.message, true);
    }
    sibuk = false;
    gambar();

    const soal = semua.filter(s => s.q && s.opts.length > 1 && s.kunci);
    if (!soal.length) return toast("Tidak ada soal yang terbaca beserta kuncinya", true);
    if (soal.length < semua.length) return toast((semua.length - soal.length) + " soal belum punya opsi atau kunci", true);

    let kode;
    do kode = kodeAcak(); while (data.paket.some(x => x.id === kode));
    try {
      await simpan([
        ["kode_paket/" + kode, { judul, durasi, aktif: true, dibuat: Date.now(),
          soal: soal.map(s => ({ q: s.q, opts: s.opts, ganda: s.kunci.length > 1 })) }],
        ["kode_kunci/" + kode, { kunci: soal.map(s => s.kunci) }]
      ]);
      $("ksJudul").value = "";
      $("ksPaket").value = "";
      toast("Kode dibuat: " + kode);
    } catch (e) { toast("Gagal membuat kode: " + e.message, true); }
  }

  function gambar() {
    const isi = {};
    ["ksJudul", "ksDurasi", "ksPaket"].forEach(i => { if ($(i)) isi[i] = $(i).value; });
    const link = new URL("remedial-kode.html", location.href).href;

    // Hanya paket milik guru yang sedang aktif (nama dari halaman Bank Soal)
    const saya = namaGuru();
    const daftarBank = data.bank.filter(p => !saya || String(p.guruNama || "").trim().toLowerCase() === saya);
    const daftarKode = [...data.paket].sort((a, b) => (b.dibuat || 0) - (a.dibuat || 0));

    $("view").innerHTML = `<div id="ks">
      <div class="card">
        <p class="t">Buat kode soal</p>

        <label class="ks-lbl" for="ksPaket">Paket soal</label>
        <select id="ksPaket" class="ks-in">
          <option value="">Pilih paket dari Bank Soal</option>
          ${daftarBank.map(p => `<option value="${esc(p.id)}">${esc(judulPaket(p))}</option>`).join("")}
        </select>
        ${daftarBank.length ? "" : '<p class="ks-hint">Belum ada paket soal. Tambahkan dulu di menu Bank Soal.</p>'}

        <div class="ks-grid">
          <div>
            <label class="ks-lbl" for="ksJudul">Judul remedial</label>
            <input id="ksJudul" class="ks-in" type="text" autocomplete="off" placeholder="Kosongkan untuk memakai nama paket">
          </div>
          <div>
            <label class="ks-lbl" for="ksDurasi">Durasi (menit)</label>
            <input id="ksDurasi" class="ks-in" type="number" min="1" value="60">
          </div>
        </div>

        <button id="ksBuat" class="ks-btn p ks-submit"${sibuk ? " disabled" : ""}>${sibuk ? "Membaca soal..." : "Buat kode"}</button>

        <div class="ks-link">
          <div><small>Tautan untuk siswa</small><a href="${esc(link)}" target="_blank">${esc(link)}</a></div>
          <button class="ks-btn" id="ksSalinLink" type="button">Salin tautan</button>
        </div>
      </div>

      <div class="ks-judul"><p class="t">Daftar kode</p><span class="ks-n">${daftarKode.length}</span></div>

      ${daftarKode.length ? daftarKode.map(k => `
        <div class="card">
          <div class="ks-kode">
            <code>${esc(k.id)}</code>
            <span class="ks-tag ${k.aktif ? "on" : "off"}">${k.aktif ? "Aktif" : "Ditutup"}</span>
          </div>
          <p class="ks-nama">${esc(k.judul)}</p>
          <div class="ks-meta">
            <span>${(k.soal || []).length} soal</span>
            <span>${esc(k.durasi)} menit</span>
            ${k.dibuat ? `<span>Dibuat ${esc(tanggal(k.dibuat))}</span>` : ""}
          </div>
          <div class="ks-aksi">
            <button class="ks-btn" data-salin="${esc(k.id)}">Salin kode</button>
            <button class="ks-btn ${k.aktif ? "d" : ""}" data-aktif="${esc(k.id)}">${k.aktif ? "Tutup kode" : "Buka kode"}</button>
          </div>
        </div>`).join("")
        : '<div class="card ks-kosong">Belum ada kode. Buat kode pertama di atas.</div>'}
    </div>`;

    Object.entries(isi).forEach(([i, v]) => ($(i).value = v));
    $("ksBuat").onclick = buatKode;
    $("ksSalinLink").onclick = () => salin(link, "Tautan disalin.");
    $("view").querySelectorAll("[data-salin]").forEach(b => {
      b.onclick = () => salin(b.dataset.salin, "Kode " + b.dataset.salin + " disalin.");
    });
    $("view").querySelectorAll("[data-aktif]").forEach(b => {
      b.onclick = () => {
        const k = data.paket.find(x => x.id === b.dataset.aktif);
        simpan([["kode_paket/" + k.id, { aktif: !k.aktif }]]).catch(e => toast(e.message, true));
      };
    });
  }

  return () => { pasangGaya(); gambar(); if (!mulai) dengar(); };
}