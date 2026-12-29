# GA Fellowship — Standalone Android App (`.apk`) & iPhone Guide

Your project is now set up with **Capacitor** so GitHub automatically builds a **real standalone Android `.apk`** (`GA-Fellowship.apk`) with all fellowship screens, assets, Bible reader, and offline tools packaged inside the app—separate from the browser.

**All data stays synced** with your exact same Firebase database (`testimonies`, `prayerRequests`, `devotions`, highlights, notes, and Admin Desk).

---

## 1. Build Your First `GA-Fellowship.apk` (Automatic & Free)

1. **Sync / push this project to GitHub** (`main` branch).
2. Open your GitHub repository and tap the **Actions** tab.
3. You’ll see **“Build GA Fellowship Android APK”** running automatically (takes ~3–5 minutes).
4. Once it turns green, open your repository’s **Releases** page — **`GA-Fellowship.apk`** is published under the **`latest`** release!

Your permanent direct download link will look like this:

```text
https://github.com/<YOUR-GITHUB-USERNAME>/<YOUR-REPO-NAME>/releases/latest/download/GA-Fellowship.apk
```

Every time you push future updates to GitHub, that same download link automatically serves the newest `GA-Fellowship.apk`.

---

## 2. Connect the Website’s “Download APK” Button

In **Cloudflare Workers** (your website’s environment variables / build settings), add:

```text
VITE_ANDROID_APK_URL=https://github.com/<YOUR-GITHUB-USERNAME>/<YOUR-REPO-NAME>/releases/latest/download/GA-Fellowship.apk
```

Trigger a fresh website build/deploy. From then on, Android visitors who tap **Download APK** on your website download **`GA-Fellowship.apk`** directly—just like Vidmate!

*(If you ever download the `.apk` file and prefer hosting it on Cloudflare instead, you can also place it at `public/downloads/GA-Fellowship.apk` and set `VITE_ANDROID_APK_URL=/downloads/GA-Fellowship.apk`.)*

---

## 3. iPhone / iPad Members (Safari Home Screen)

iPhones do not allow installing `.apk` files outside the App Store. When an iPhone member taps **Download App**, the app automatically shows the **iPhone (Safari)** guide:

1. Open the website in **Safari**.
2. Tap the **Share** icon.
3. Tap **Add to Home Screen → Add**.

---

## 4. Check Firebase Sign-In Domain

Inside the Android `.apk`, Capacitor runs the bundled app on origin `https://localhost`.  
Make sure **`localhost`** is listed under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works smoothly inside the APK.

---

## 5. Optional: Permanent Release Signing Key

Without secrets, GitHub builds a ready-to-install debug-signed `GA-Fellowship.apk` right away so your first build works immediately.

If you later want seamless in-place upgrades across every future APK version (without uninstalling the old copy), generate one Android keystore on a computer and add these 4 GitHub Repository Secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The workflow detects them automatically and switches to signing your release APK with your permanent key.
