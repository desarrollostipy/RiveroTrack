import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Versión = momento en que se publicó (hora de Paraguay). La app la muestra en Mi perfil y la
// compara con /version.json, que siempre se pide al servidor.
const VERSION = new Intl.DateTimeFormat('es-PY', { timeZone: 'America/Asuncion', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .format(new Date())
  .replace(',', '')

export default defineConfig({
  define: { __VERSION__: JSON.stringify(VERSION) },
  plugins: [
    {
      name: 'version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: VERSION }) })
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-rivero.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Rivero Track & Field',
        short_name: 'Rivero',
        description: 'Planes, sesiones y cuotas de Rivero Track & Field',
        lang: 'es-PY',
        id: '/',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Igual al fondo del modo noche (el principal): al abrir no hay destello blanco.
        background_color: '#071A3D',
        theme_color: '#071A3D',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Las funciones de Netlify nunca se sirven desde la caché.
        navigateFallbackDenylist: [/^\/api\//],
        // Recibir y mostrar notificaciones push.
        importScripts: ['/push-sw.js'],
        // Los gráficos (y el Excel) pesan mucho y casi no se usan: no se bajan al instalar,
        // se guardan la primera vez que se abren.
        globIgnores: ['**/BarChart-*.js', '**/browser-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && /\/assets\/(BarChart|browser)-.*\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'rivero-graficos', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 60 } },
          },
          {
            // Tipografías de Google: se guardan para que la app se vea bien sin internet.
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: { cacheName: 'rivero-fuentes', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
})
