// Nilai Remedial Kode (guru): membaca kode_paket, kode_kunci (kunci), kode_hasil (jawaban siswa)
// Dipisah dari kodesoal.js. Dipasang sebagai halaman tersendiri, sama seperti buatKodeSoal.

const NILAI_TUNTAS = 75;  // di atas ini: hijau
const NILAI_CUKUP = 60;   // di atas ini: kuning, di bawahnya merah

const GAYA = `
.nk-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.nk-in{flex:1 1 200px;min-width:0;padding:11px 14px;border-radius:10px;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit}
.nk-info{margin:12px 0 0;font-size:13px;opacity:.75}
.nk-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:14px}
.nk-stat{padding:14px 16px;border-radius:14px;border:1px solid rgba(128,128,128,.25);background:var(--card,rgba(128,128,128,.06))}
.nk-stat b{display:block;font-size:28px;line-height:1.15}
.nk-stat span{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;opacity:.7}
.nk-stat.ok b{color:#16a34a}.nk-stat.low b{color:#dc2626}
.nk-wrap{overflow-x:auto;border:1px solid rgba(128,128,128,.25);border-radius:14px;background:var(--card,transparent)}
.nk-tbl{width:100%;border-collapse:collapse;min-width:560px}
.nk-tbl th{padding:12px 14px;text-align:left;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;background:rgba(128,128,128,.12)}
.nk-tbl td{padding:12px 14px;border-top:1px solid rgba(128,128,128,.18);vertical-align:middle}
.nk-tbl tbody tr:nth-child(even){background:rgba(128,128,128,.05)}
.nk-tbl tbody tr:hover{background:rgba(99,102,241,.09)}
.nk-c{text-align:center;width:48px}
.nk-r{text-align:right}
.nk-nm{font-weight:600}
.nk-kls{display:inline-block;padding:3px 11px;border-radius:999px;background:rgba(99,102,241,.15);font-size:12px;font-weight:600;white-space:nowrap}
.nk-bar{display:flex;align-items:center;gap:10px;min-width:140px}
.nk-bar i{flex:1;height:7px;border-radius:99px;background:rgba(128,128,128,.22);overflow:hidden}
.nk-bar u{display:block;height:100%;border-radius:inherit;text-decoration:none}
.nk-bar span{font-variant-numeric:tabular-nums;font-size:13px;white-space:nowrap}
.nk-nilai{display:inline-block;min-width:48px;padding:4px 12px;border-radius:999px;text-align:center;font-weight:700}
.nk-nilai.ok{background:rgba(22,163,74,.16);color:#16a34a}
.nk-nilai.mid{background:rgba(245,158,11,.18);color:#d97706}
.nk-nilai.low{background:rgba(220,38,38,.15);color:#dc2626}
.nk-bar.ok u{background:#16a34a}.nk-bar.mid u{background:#f59e0b}.nk-bar.low u{background:#dc2626}
.nk-kosong{padding:32px 16px;text-align:center;opacity:.7}
.nk-kode{font-family:monospace;font-weight:700;letter-spacing:.06em}
.nk-tag{display:inline-block;margin-left:6px;padding:1px 9px;border-radius:999px;font-size:11px;font-weight:700}
.nk-tag.on{background:rgba(22,163,74,.16);color:#16a34a}.nk-tag.off{background:rgba(128,128,128,.2)}
@media(max-width:600px){.nk-stat b{font-size:22px}.nk-tbl th,.nk-tbl td{padding:10px}}
`;

const tingkatNilai = n => (n >= NILAI_TUNTAS ? "ok" : n >= NILAI_CUKUP ? "mid" : "low");

// "wina  putri" -> "Wina Putri" (hanya untuk tampilan)
const rapi = s => String(s || "").trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

export function buatNilaiKode({ $, esc, toast, db }) {
  const data = { paket: [], kunci: [], hasil: [] };
  let mulai = false, pilih = "", cari = "", kelasPilih = "";

  function pasangGaya() {
    if (document.getElementById("nk-gaya")) return;
    const s = document.createElement("style");
    s.id = "nk-gaya";
    s.textContent = GAYA;
    document.head.appendChild(s);
  }

  function dengar() {
    mulai = true;
    [["paket", "kode_paket"], ["kunci", "kode_kunci"], ["hasil", "kode_hasil"]]
      .forEach(([k, col]) => db.collection(col).onSnapshot(
        s => { data[k] = s.docs.map(d => ({ id: d.id, ...d.data() })); if ($("nk")) gambar(); },
        e => toast("Gagal memuat " + col + ": " + e.message, true)
      ));
  }

  // Nilai tiap siswa untuk satu kode
  function ambil(kode) {
    const kunci = data.kunci.find(x => x.id === kode)?.kunci;
    if (!kunci) return { kunci: null, baris: [] };
    const baris = data.hasil.filter(h => h.kode === kode)
      .map(h => {
        const benar = kunci.filter((k, i) => (h.jawaban || [])[i] === k).length;
        return { h, benar, nilai: Math.round(benar / kunci.length * 100) };
      })
      .sort((a, b) =>
        String(a.h.kelas).localeCompare(String(b.h.kelas), "id", { numeric: true }) ||
        String(a.h.nama).localeCompare(String(b.h.nama), "id"));
    return { kunci, baris };
  }

  // Bagian hasil (statistik + tabel); dipanggil ulang saat mengetik/memilih kelas
  function isiHasil() {
    const box = $("nkHasil");
    if (!box) return;
    if (!pilih) { box.innerHTML = ""; return; }

    const { kunci, baris } = ambil(pilih);
    if (!kunci) { box.innerHTML = '<div class="card nk-kosong">Kunci belum termuat.</div>'; return; }

    const q = cari.trim().toLowerCase();
    const tampil = baris.filter(r =>
      (!kelasPilih || String(r.h.kelas) === kelasPilih) &&
      (!q || String(r.h.nama || "").toLowerCase().includes(q)));

    if (!baris.length) { box.innerHTML = '<div class="card nk-kosong">Belum ada jawaban masuk untuk kode ini.</div>'; return; }
    if (!tampil.length) { box.innerHTML = '<div class="card nk-kosong">Tidak ada siswa yang cocok dengan pencarian.</div>'; return; }

    const nilai = tampil.map(r => r.nilai);
    const rata = Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length * 10) / 10;

    box.innerHTML = `
      <div class="nk-stats">
        <div class="nk-stat"><b>${tampil.length}</b><span>Siswa</span></div>
        <div class="nk-stat"><b>${rata}</b><span>Rata-rata</span></div>
        <div class="nk-stat ok"><b>${Math.max(...nilai)}</b><span>Tertinggi</span></div>
        <div class="nk-stat low"><b>${Math.min(...nilai)}</b><span>Terendah</span></div>
      </div>
      <div class="nk-wrap"><table class="nk-tbl">
        <thead><tr>
          <th class="nk-c">No</th><th>Nama</th><th>Kelas</th><th>Benar</th><th class="nk-r">Nilai</th>
        </tr></thead>
        <tbody>
          ${tampil.map((r, i) => {
            const lv = tingkatNilai(r.nilai);
            return `<tr>
              <td class="nk-c">${i + 1}</td>
              <td class="nk-nm">${esc(rapi(r.h.nama))}</td>
              <td><span class="nk-kls">${esc(r.h.kelas)}</span></td>
              <td><div class="nk-bar ${lv}"><i><u style="width:${r.nilai}%"></u></i><span>${r.benar}/${kunci.length}</span></div></td>
              <td class="nk-r"><span class="nk-nilai ${lv}">${r.nilai}</span></td>
            </tr>`;
          }).join("")}
        </tbody>
      </table></div>`;
  }

  function gambar() {
    const paket = [...data.paket].sort((a, b) => (b.dibuat || 0) - (a.dibuat || 0));
    if (pilih && !paket.some(p => p.id === pilih)) pilih = "";
    if (!pilih && paket.length) pilih = paket[0].id;

    const p = paket.find(x => x.id === pilih);
    const kelasAda = pilih
      ? [...new Set(ambil(pilih).baris.map(r => String(r.h.kelas || "")).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
      : [];
    if (kelasPilih && !kelasAda.includes(kelasPilih)) kelasPilih = "";

    $("view").innerHTML = `<div id="nk">
      <div class="card"><p class="t">Nilai remedial</p>
        ${paket.length ? `
          <div class="nk-row">
            <select id="nkKode" class="nk-in" aria-label="Pilih kode">
              ${paket.map(x => `<option value="${esc(x.id)}"${x.id === pilih ? " selected" : ""}>${esc(x.id)} · ${esc(x.judul)}</option>`).join("")}
            </select>
          </div>
          <div class="nk-row" style="margin-top:10px">
            <input id="nkCari" class="nk-in" type="search" autocomplete="off" placeholder="Cari nama siswa…" value="${esc(cari)}">
            <select id="nkKelas" class="nk-in" aria-label="Filter kelas">
              <option value="">Semua kelas</option>
              ${kelasAda.map(k => `<option value="${esc(k)}"${k === kelasPilih ? " selected" : ""}>Kelas ${esc(k)}</option>`).join("")}
            </select>
          </div>
          <p class="nk-info">
            <span class="nk-kode">${esc(p.id)}</span>
            <span class="nk-tag ${p.aktif ? "on" : "off"}">${p.aktif ? "Aktif" : "Ditutup"}</span>
            · ${(p.soal || []).length} soal · ${esc(p.durasi)} menit
          </p>`
          : '<p class="msg">Belum ada kode soal. Buat dulu di halaman Kode Soal.</p>'}
      </div>
      <div id="nkHasil"></div>
    </div>`;

    if ($("nkKode")) {
      $("nkKode").onchange = e => { pilih = e.target.value; kelasPilih = ""; gambar(); };
      $("nkCari").oninput = e => { cari = e.target.value; isiHasil(); };
      $("nkKelas").onchange = e => { kelasPilih = e.target.value; isiHasil(); };
    }
    isiHasil();
  }

  return () => { pasangGaya(); gambar(); if (!mulai) dengar(); };
}