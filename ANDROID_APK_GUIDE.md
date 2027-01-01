# GA Fellowship — Standalone Android App (`.apk`) & iPhone Guide

Your project is now set up with **Capacitor** so GitHub automatically builds a **real standalone Android `.apk`** (`GA-Fellowship.apk`) with all fellowship screens, assets, Bible reader, and offline tools packaged inside the app—separate from the browser.

**All data stays synced** with your exact same Firebase database (`testimonies`, `prayerRequests`, `devotions`, highlights, notes, and Admin Desk).

---

## 1. Build Your First `GA-Fellowship.apk` (Automatic & Free)

1. **Sync / push this project to GitHub** (`main` branch).
2. Open your GitHub repository and tap the **Actions** tab.
3. You’ll see **“Build GA Fellowship Android APK”** running automatically (takes ~3–5 minutes).
4. Once it turns green, open your repository’s **Releases** page — **`GA-Fellowship.apk`** is published under the **`latest`** release!

Your permanent direct download link is:

```text
https://github.com/jkpem44-ux/the-great-awakening-/releases/latest/download/GA-Fellowship.apk
```

Every time you push future updates to GitHub (`main`), that same download link automatically serves the newest `GA-Fellowship.apk`.

---

## 2. Website “Download APK” Button (Already Connected!)

The website’s **Download APK** button is already wired straight to:

```text
https://github.com/jkpem44-ux/the-great-awakening-/releases/latest/download/GA-Fellowship.apk
```

You **do not** need to add any environment variable in Cloudflare Workers or AI Studio.

> **Important visibility check:** Make sure your GitHub repository (`jkpem44-ux/the-great-awakening-`) is set to **Public** so visitors can download `GA-Fellowship.apk` directly without needing a GitHub account.  
> If you prefer keeping the repository **Private**, download the `.apk` once from **Releases**, place it at `public/downloads/GA-Fellowship.apk`, and update `androidApkUrl` in `src/data/fellowshipData.ts` to `/downloads/GA-Fellowship.apk`.

---

## 3. iPhone / iPad Members (Safari Home Screen)

iPhones do not allow installing `.apk` files outside the App Store. When an iPhone member taps **Download App**, the app automatically shows the **iPhone (Safari)** guide:

1. Open the website in **Safari**.
2. Tap the **Share** icon.
3. Tap **Add to Home Screen → Add**.

---

## 4. Check Firebase Sign-In Domain & API Key Referrer Allowlist

Inside the Android `.apk`, Capacitor runs the bundled app on origin `https://localhost`.

1. **Firebase Authorized domains** (`gen-lang-client-0155140805`): Ensure **`localhost`** is listed under **Firebase Console → Authentication → Settings → Authorized domains** *(already configured)*.
2. **Google Cloud API Key HTTP Referrers** (fixes `auth/permission-denied-on-the-service` for Google Sign-In, Email/Password, and token refresh inside the APK):
   - Open **Google Cloud Console → APIs & Services → Credentials** for project `gen-lang-client-0155140805`:
     `https://console.cloud.google.com/apis/credentials?project=gen-lang-client-0155140805`
   - Edit the Browser/Web API key matching `firebase-applet-config.json` (`apiKey`).
   - Under **Application restrictions → Websites (HTTP referrers)**, add:
     - `https://localhost/*`
     - `https://localhost`
   - Under **API restrictions**, confirm **Identity Toolkit API** and **Token Service API** are allowed (if restricted).
   - Click **Save** (changes take effect within 1–5 minutes). No APK rebuild is needed afterward.

---

## 5. Optional: Permanent Release Signing Key

Without secrets, GitHub builds a ready-to-install debug-signed `GA-Fellowship.apk` right away so your first build works immediately.

If you later want seamless in-place upgrades across every future APK version (without uninstalling the old copy), generate one Android keystore on a computer and add these 4 GitHub Repository Secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The workflow detects them automatically and switches to signing your release APK with your permanent key.
