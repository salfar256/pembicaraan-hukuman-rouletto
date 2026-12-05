# 🎙️ Kartu Bicara & Roulette Hukuman

Game kartu bicara untuk mempererat hubungan **pengasuh dan pengabdi**, serta **antarpengabdi**.
Pemain mengambil kartu topik, lalu bicara selama 2 menit. Kalau gagal menurut penilaian kelompok, ia memutar **roulette hukuman**. Semua hukuman dilakukan di tempat, misalnya bernyanyi, menirukan gaya, atau tantangan lidah.

## Fitur

- **100 kartu topik** dalam 6 kategori: 🟢 Pemanasan, 🟡 Kenangan Mondok, 🔵 Khidmah, 🟣 Saling Mengenal, 🟠 Kehidupan Pribadi, 🔴 Reflektif
- **56 hukuman** dalam 6 kelompok, termasuk 🌟 daftar khusus pengasuh dan 💛 hukuman hangat
- Timer bicara dengan waktu berpikir, bunyi peringatan, dan tombol "berhenti" atau "langsung gagal"
- **Voting kelompok** per pemain dengan perhitungan mayoritas otomatis
- **Roulette** animasi yang mengutamakan hukuman yang belum pernah keluar
- **Kartu Pass** per pemain (ganti topik tanpa hukuman)
- Kartu 🔴 merah baru masuk mulai putaran tertentu (bisa diatur)
- Mode **putra & putri bersama**: kartu soal pendamping hidup dan hukuman pijat pundak otomatis dikeluarkan
- **Keringanan**: pemain yang kalah 2× berturut-turut mendapat roulette hukuman hangat
- Skor, riwayat, dan permainan tersimpan otomatis di browser (bisa dilanjutkan)
- Responsif untuk HP, laptop, dan proyektor

## Cara memakai

Buka `index.html` di browser. Tidak perlu instalasi atau server.

### Online lewat GitHub Pages

1. Buka **Settings → Pages** di repo ini.
2. Pada *Source*, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Setelah beberapa menit, game bisa dibuka di
   `https://salfar256.github.io/pembicaraan-hukuman-rouletto/`

## Mengubah topik atau hukuman

Semua isi kartu ada di [`js/data.js`](js/data.js). Tambah, hapus, atau ubah baris di `TOPICS` dan `PENALTIES`.
Tanda `true` di akhir baris berarti kartu itu dikeluarkan saat mode putra & putri bermain bersama.

## Struktur

```
index.html      halaman utama
css/style.css   tampilan
js/data.js      daftar topik & hukuman
js/app.js       logika game (timer, voting, roulette)
```
