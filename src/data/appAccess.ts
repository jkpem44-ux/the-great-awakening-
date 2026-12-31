export const ANDROID_APK_DOWNLOAD_URL =
  String(
    (import.meta.env as Record<string, string | undefined>).VITE_ANDROID_APK_URL ?? ''
  ).trim() ||
  'https://github.com/jkpem44-ux/the-great-awakening-/releases/latest/download/GA-Fellowship.apk';
