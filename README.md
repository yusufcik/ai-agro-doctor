# AI Agro Doctor

O'simlik surati asosida dastlabki AI tahlil beradigan mobil ilova (React + Vite + Capacitor).
Server va ma'lumotlar bazasi yo'q: tarix telefonning o'zida saqlanadi. Faqat Gemini kalitini
yashirib turuvchi kichik proksi (`worker/`, Cloudflare Workers, bepul) kerak.

## Nima kerak
1. **Gemini API kaliti** — https://aistudio.google.com/apikey
2. **Cloudflare akkaunti** (bepul) — proksi uchun
3. **GitHub repozitoriy** — build uchun
4. **Keystore** (imzo fayli) — Play Market uchun

## 1. Proksini ishga tushirish
```bash
cd worker
npx wrangler login
npx wrangler secret put GEMINI_API_KEY      # kalitni kiriting
npx wrangler deploy                          # https://agro-doctor-api.<nom>.workers.dev beradi
```
Tekshirish: `<manzil>/health` ochilsa `{"status":"ok"}` chiqadi.
Limit `wrangler.toml` ichida sozlanadi (standart: 10 daqiqada 3 ta tahlil).

## 2. Keystore yaratish (bir marta)
```bash
keytool -genkey -v -keystore release.jks -alias agro -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.jks > release.b64       # macOS: base64 -i release.jks
```
`release.jks` faylini yo'qotmang va GitHub'ga yuklamang.

## 3. GitHub sozlamalari (Settings → Secrets and variables → Actions)
- **Variables:** `API_URL` = proksi manzili
- **Secrets:** `KEYSTORE_BASE64` (release.b64 mazmuni), `KEYSTORE_PASSWORD`, `KEY_ALIAS` (`agro`), `KEY_PASSWORD`

## 4. Build
Actions → "Android build" → Run workflow. Tugagach **agro-doctor-release** artifaktidan
`agro-doctor.apk` (sinash uchun) va `agro-doctor.aab` (Play Market uchun) ni yuklab oling.
`versionCode` har build bilan avtomatik oshadi.

`capacitor.config.ts` ichidagi `appId` ni (`uz.agrodoctor.app`) o'zingizniki bilan almashtiring — Play Marketga chiqqandan keyin o'zgartirib bo'lmaydi.

## Lokal ishga tushirish
```bash
npm install
cp .env.example .env     # VITE_API_URL ni to'ldiring
npm run dev
npm test
```

## Play Market uchun
- **Maxfiylik siyosati URL** kerak (suratlar Google Gemini'ga yuboriladi). Ilova ichidagi "Maxfiylik" matnidan nusxa olib, oddiy sahifaga joylang.
- **Data safety** formasida suratlar tashqi xizmatga yuborilishini ko'rsating. Gemini bepul tarifi shartlarini (ma'lumotdan foydalanish) tekshirib chiqing; zarur bo'lsa pullik tarifga o'ting.
- Ilova ikonkasini almashtiring (hozir standart Capacitor ikonkasi).
- Yangi dasturchi akkauntlari uchun Play Console qo'shimcha sinov talablarini qo'yishi mumkin — Console'da tekshiring.

## Qabul qilingan qarorlar
- Next.js/Prisma/PostgreSQL o'rniga Vite + Capacitor, baza o'rniga localStorage (siz so'ragandek).
- Kalit ilovada emas, Worker'da. Worker'dagi rate limit taxminiy (har bir isolate uchun); qat'iy limit kerak bo'lsa Cloudflare Rate Limiting qoidasi qo'shing.
- Rasm telefonda 1280 px ga kichraytiriladi va qayta kodlanadi (GPS/EXIF o'chadi).
- Tarix oxirgi 20 ta tahlil bilan cheklangan; tahlil qilib bo'lmagan natijalar tarixga yozilmaydi.

## Hali qilinmagan
- "Namuna natija" (DEMO) ekrani.
- Ilovada rate limit xabarlari faqat serverdan keladi (mijozda alohida hisob yo'q).
- Kod mmening muhitimda ishga tushirib sinalmagan (internet yo'q edi): birinchi build'da xato chiqsa, log'ni yuboring.
