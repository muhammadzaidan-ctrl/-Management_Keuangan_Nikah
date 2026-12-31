# Panduan memasang website

**Coba dulu:** buka `index.html` di browser laptop. Ini mode lokal; data tidak sinkron dan **tidak ikut pindah** ke versi online.

## 1. Buat database (Firebase, paket Spark gratis)
1. Buka https://console.firebase.google.com lalu buat project.
2. **Authentication → Sign-in method**: aktifkan **Google**.
3. **Firestore Database → Create database**: pilih lokasi Jakarta (`asia-southeast2`), mode **production**.
4. Tab **Rules**: tempel isi `firestore.rules`, ganti dua email, **Publish**.
5. **Project settings → Your apps → Web (</>)**: daftarkan app, salin `firebaseConfig`.

## 2. Isi konfigurasi
Di `app.js`, ganti `const FIREBASE_CONFIG = null;` dengan objek yang disalin, contoh:
`const FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };`

`apiKey` ini memang boleh terlihat publik. Yang melindungi data adalah **rules** di langkah 4, jadi jangan dilewati.

## 3. Online-kan
1. Masukkan `index.html`, `style.css`, dan `app.js` ke satu folder, lalu tarik folder itu ke https://app.netlify.com/drop (daftar akun gratis supaya situsnya tidak hilang).
2. Salin domainnya (misal `nama.netlify.app`), tambahkan di Firebase **Authentication → Settings → Authorized domains**.
3. Buka domain itu di HP bro dan pasangan, masuk dengan Google.

## Cek keamanan
Coba masuk pakai akun Google ketiga. Harus muncul "belum diberi akses".
