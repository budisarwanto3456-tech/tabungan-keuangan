# Finora
Next.js, TypeScript, Tailwind CSS. Run npm ci, npm run dev. Production: npm run build && npm start. Deploy this server-backed version to a Node.js host such as Vercel. 

## Neon setup
1. Create a Neon PostgreSQL project. Run neon/001_finora.sql in its SQL editor.
2. Set DATABASE_URL to a Neon pooled SSL connection string, FINORA_APP_ORIGIN to your app origin in hosting secrets. Never expose these variables in NEXT_PUBLIC_* or GitHub.
3. Open Finora and register with a unique email and strong password. New accounts start empty. Changes are saved automatically with revision checks. Legacy browser demo data is removed on startup; legacy local records are left untouched.
4. Verify using a separate test account that workspaces are isolated, login/logout works, and revision conflicts are rejected. Use HTTPS in production. Email accounts are identifiers only; email verification, password recovery, MFA, account lockout recovery, and production penetration testing remain follow-up work.

The API uses hashed sessions in HttpOnly cookies, scrypt password hashing, origin checks, per-account rate limits, parameterized SQL, per-user query scoping, and transactional revision checks. Module tables store validated JSONB records with relational ownership. Neon schema and API require deployment and live verification; no bank credentials or real money transfer is supported.

## Cloudflare Workers
This version uses OpenNext with request-scoped Neon WebSocket pools. On Cloudflare Workers, import the GitHub repo `budisarwanto3456-tech/tabungan-keuangan`, build with `npm run build:cloudflare`, deploy with `npx wrangler deploy`, and add the runtime secrets `DATABASE_URL` in Settings > Variables and Secrets. Set `FINORA_APP_ORIGIN` to the final HTTPS Worker URL. Never put credentials in the Git repo or build variables exposed to browser code. A Next.js static export is not the production deployment. Test auth, workspace save/load and CPU/connection limits before entering real financial data.

## OCR lokal dan Cloudflare Workers AI
- Tesseract.js berjalan pada browser dan memuat worker, WebAssembly, serta model Indonesia/Inggris dari aset satu origin yang dibuat oleh `npm run prepare:ocr` sebelum build. OCR lokal tidak mengunggah foto dan tidak perlu API key. Hasil yang valid dapat langsung dicatat jika rekening unik terdeteksi; hasil yang meragukan dapat dikoreksi tanpa memindai ulang.
- Binding `AI` dideklarasikan di `wrangler.jsonc` dan `/api/ai` memeriksa keberadaannya. Gunakan model Llama 3.1 8B FP8 Fast. Analisis memerlukan sesi login dan tindakan eksplisit pengguna; hanya agregat rasio, kategori generik, dan skor dikirim, bukan nama, struk, rekening atau nominal asli.
- Maksimal 5 permintaan per pengguna dan 30 per aplikasi per hari UTC; Workers AI sendiri juga memiliki batas paket. Tidak mengaktifkan paket berbayar. Analisis berbasis aturan tetap tersedia jika layanan AI gagal atau kuota habis.
- Uji pemindaian pada desktop/mobile dan satu akun uji sebelum menggunakan data pribadi. Status binding terdeteksi tidak menjamin model berhasil melakukan inferensi.

- Scan AI Vision (opsional): `/api/receipt-ai` memakai binding `AI` dan model `@cf/moondream/moondream3.1-9B-A2B`. Foto JPEG dikompresi di browser dan dikirim ke Cloudflare hanya setelah pengguna mengaktifkan opsi AI. Foto tidak disimpan di database Finora; hasil AI perlu konfirmasi sebelum dicatat. OCR lokal tetap tersedia bila AI gagal, lambat, atau kuota habis.
- Endpoint AI Vision memerlukan sesi login, origin valid, persetujuan, batas ukuran, dan kuota 10 per akun serta 100 per aplikasi per hari UTC. Kuota ini membatasi permintaan aplikasi, bukan jaminan biaya provider. Uji model di Worker QA sebelum menggunakannya dengan struk pribadi.
- Catat suara mendukung beberapa item dengan rekening bersama di akhir ucapan. Seluruh batch divalidasi sekaligus dan tidak mencatat sebagian jika ada masalah.

### Foto struk dari kamera
Menu Scan menyediakan dua input terpisah. **Ambil foto struk** menggunakan native HTML capture (kamera belakang pada perangkat yang mendukung), sedangkan **Pilih dari galeri** memilih foto yang sudah disimpan. Browser desktop atau perangkat yang tidak mendukung capture dapat menampilkan pemilih file. Kedua jalur menggunakan pemindaian lokal atau AI Vision opsional; format JPG, PNG, WebP, HEIC/HEIF jika browser mendukung, hingga 20 MB.

## Smart Notification Center
- Migration: `neon/002_notifications.sql` creates four additive tables; existing finance tables are unchanged.
- Notification center requires a signed-in Finora account. Users opt in and choose preferences.
- Scheduled worker: `worker-entry.ts`, Cron Trigger `0 1 * * *` (08:00 WIB daily). Reads saved cloud records, deduplicates reminders by event key, and sends at most one reminder push per device/day. The bounded scheduler is designed for the current small personal workspace (8 enabled accounts and 5 device deliveries per run); expand with pagination/queues if serving many accounts.
- The browser requests permission only when the user taps **Aktifkan notifikasi HP**. VAPID key pair is generated once server-side and kept in Neon; only the public key is exposed. The push endpoint is restricted to recognized push providers. By default push carries no private payload. Migration `neon/004_notification_payload.sql` adds per-device Web Push subscription keys and an opt-in detail setting. Opted-in devices receive encrypted (RFC 8291) inbox title/body including transaction amount and account; lock-screen visibility remains controlled by the OS. Immediate delivery is bounded to five alerts per save, with a summary for extra items. A provider accepting a push does not prove display on the device.
- Android requires a compatible browser; iOS requires home-screen installation and push support. The built-in **Kirim tes** button sends a real push after device registration (rate limited).
- To run rule/signature tests: `node scripts/test-notifications.mjs`. Build: `npm run build:cloudflare`; validation: `npx wrangler deploy --dry-run`.
- Gajian defaults to the first of the month when enabled; weekly summary is rule-based, no external AI call. Notification schedule uses WIB and only saved cloud records. Disabled preferences stop new account notifications; existing inbox entries remain.

## Mobile & onboarding
- Pengguna baru melihat lima slide pengenalan sebelum login. Sesi cloud yang masih aktif langsung memuat workspace Neon. Tidak ada mode demo atau akses tamu.
- Beranda mobile hanya menampilkan saldo, pemasukan/pengeluaran, fitur lain, dan arus kas. Menu Scan memuat OCR, catat manual (pemasukan/pengeluaran/transfer), dan pemilih periode laporan. Riwayat transaksi menampilkan semua tanggal dan dapat dibuka untuk edit atau hapus. Pengaturan berisi privasi saldo, tema, notifikasi, serta kontrol akun dan penyimpanan.
- Lima ilustrasi WebP orisinal digunakan ulang pada rotasi login dan onboarding.

## Akun dan keamanan
- Navigasi mobile: Beranda, Transaksi, Scan, Rekening, Akun. Tabungan berada di Fitur lainnya.
- Halaman Akun berisi detail identitas, tanggal pendaftaran, sesi aktif, tema/privasi, notifikasi, pemasangan PWA, ekspor cadangan JSON, dan keluar akun.
- Endpoint akun memerlukan sesi serta pemeriksaan origin untuk mutasi. Perubahan kata sandi memverifikasi sandi lama, menerapkan panjang 12–128 karakter, membatasi percobaan, dan merotasi sesi perangkat saat ini sekaligus mengakhiri sesi lainnya. Keluar dari perangkat lain memerlukan sandi saat ini.
- Uji validasi dengan `node scripts/test-account.mjs`. Tidak ada perubahan tabel finansial.
- Migrasi `neon/003_account_profile.sql` menambah nama tampilan opsional tanpa mengubah catatan keuangan. Nama profil disinkronkan melalui endpoint akun; email login tetap tidak dapat diedit tanpa proses verifikasi email.


### Custom domain migration

`https://finoraa.id` is an additional production app origin; `FINORA_APP_ORIGIN` and `FINORA_AUTH_ORIGIN` may remain on the original Worker URL while existing installations migrate. `FINORA_ADDITIONAL_APP_ORIGIN` is an exact HTTPS origin, not a wildcard, and only authorizes requests arriving at that origin. Email/password authentication and workspace operations are supported on the new domain. OAuth callback and passkey RP configuration are still tied to the original authentication origin until a dedicated migration is completed. PWA installation, cookies, and browser push subscriptions are origin-specific: install/sign in/enable notifications again on the new origin. No financial database migration is required.

### Public onboarding and OAuth

Registration by email/password is public, with IP and per-email throttling. `FINORA_REGISTRATION_DISABLED=true` closes new registrations without disabling existing logins. Email/password signup still uses email as an identifier (mailbox verification and password recovery are separate follow-up integrations). Google and GitHub can sign in or create an empty workspace; Google verified email and GitHub verified primary email are required for new OAuth accounts. GitHub requests only `user:email` with no repo access. No accounts are auto-linked by email: existing users must link providers from Account after password verification. OAuth-only users can set their first Finora password in Account within ten minutes of a fresh provider login; passkeys are activated in Account after password setup. Passkey login appears on devices after registration. No database schema change required.

To enable social sign-in at the official domain, set the providers' callback to `https://finoraa.id/api/auth-methods` and then set `FINORA_GITHUB_AUTH_ORIGIN=https://finoraa.id` or `FINORA_GOOGLE_AUTH_ORIGIN=https://finoraa.id` respectively in Worker runtime variables. Keep `FINORA_AUTH_ORIGIN` as the fallback for providers not migrated yet. The original domain remains usable for email/password, but social login uses the single configured callback origin. Google OAuth authorized domains and production consent publishing also need verification in the provider console. Do not mark providers as fully tested until a real user completes a sign-in.

### Email OTP, password reset, account recovery

Apply `migrations/2026-12-26-email-otp.sql` on a test branch then production. Configure Resend sending domain `mail.finoraa.id`; add `RESEND_API_KEY` (sending-only) and a random `FINORA_OTP_SECRET` of at least 32 characters as Worker secrets, `FINORA_EMAIL_FROM=Finora <no-reply@mail.finoraa.id>` as a variable. After verifying a real email delivery with these credentials, explicitly set `FINORA_EMAIL_OTP_ENABLED=true`. The existing email/password flow remains available while disabled. When enabled, registration is pending until the 6-digit OTP is consumed; existing email/password accounts verify once on their next password login, not on every subsequent login. Provider-verified Google/GitHub email is recorded only when it equals the account email. No automatic linking by email. Passkeys on older unverified accounts require one verified email password login first.

Recovery sends a code only to previously verified email addresses, returning a generic response for unknown/unverified email. For existing unverified accounts, sign in with the known password first to verify; no unsupported reset by arbitrary email. Codes are HMAC-protected, expire in ten minutes, allow up to five failed attempts and two resends, and are consumed transactionally. Resending replaces the previous code. Reset invalidates all account sessions; the user then signs in again. Expired challenges are cleaned on issuance and daily Worker cron. Test the complete flow using a controlled account before activating public OTP. No actual OTPs or API keys belong in logs, source control or frontend config. `node --test scripts/test-email-otp.mjs` tests the core code and email template.
