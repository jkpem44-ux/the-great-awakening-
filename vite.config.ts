import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const appVersion = String(process.env.VITE_APP_VERSION || '').trim() || '1.0';
  const builtAt = new Date().toISOString();
  const bundleHash = Buffer.from(`${appVersion}:${builtAt}`).toString('base64url').slice(0, 16);

  return {
    define: {
      __APP_BUNDLE_HASH__: JSON.stringify(bundleHash),
      __APP_BUILT_AT__: JSON.stringify(builtAt),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'daily_scripture.wav',
          'fellowship_schedule.wav',
          'gentle_bell.wav',
          'instrumental_peace.wav',
        ],
        manifest: {
          id: '/',
          name: 'The Great Awakening Fellowship',
          short_name: 'GAFellowship',
          description:
            'Arise, Revive, Impact — Daily Scripture, multi-version Bible with Study notes, prayer requests & fellowship (Joel 2:28).',
          theme_color: '#070705',
          background_color: '#070705',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Only precache the lightweight app shell (never the 51MB public/assets folder)
          globPatterns: ['**/*.{js,css,html,woff2}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/privacy\.html$/,
            /^\/terms\.html$/,
            /^\/version\.json$/,
            /^\/api\//,
          ],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          runtimeCaching: [
            {
              // Live updates: operate online-first for HTML pages with quick offline fallback
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'pages-network-first-v5',
                networkTimeoutSeconds: 3,
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              // Never serve stale version manifests from the service worker cache
              urlPattern: /\/version\.json(?:\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              // Offline Bible chapters, Study Bible commentaries & cross-references (immutable CacheFirst)
              urlPattern:
                /^https:\/\/(bible\.helloao\.org|api\.midvash\.com|bolls\.life|bible-api\.com|cdn\.jsdelivr\.net\/gh\/aruljohn\/Bible-kjv)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'bible-scripture-cache',
                expiration: {maxEntries: 3500, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              // Keep logos/emblems/share images instant offline while refreshing seamlessly in background
              urlPattern: /\.(?:png|jpg|jpeg|webp)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'fellowship-images-cache-v5',
                expiration: {maxEntries: 48, maxAgeSeconds: 60 * 60 * 24 * 7},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              // Keep custom gentle notification chimes & instrumental loop available offline
              urlPattern: /\.(?:wav|mp3)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'fellowship-sounds-cache-v4',
                expiration: {maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ and writes dist/version.json for seamless
      // live update detection without browser APK re-downloads.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify({
                version: appVersion,
                builtAt,
                bundleHash,
                nativeRequired: false,
                minNativeVersion: '1.0',
              }),
              'utf-8'
            );
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
