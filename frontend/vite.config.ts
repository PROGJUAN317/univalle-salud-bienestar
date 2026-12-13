import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// En desarrollo (npm run dev) Vite sirve el front en :5173 y reenvía /api al backend (:3000),
// así el navegador siempre habla con un único origen, igual que en producción.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Las fuentes pequeñas se incrustarían como data:, y la CSP (font-src 'self') las bloquea.
    assetsInlineLimit: (archivo) => (/\.(woff2?|ttf|otf)$/i.test(archivo) ? false : undefined),
  },
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.API_URL || 'http://localhost:3000', changeOrigin: false } },
  },
  test: {
    environment: 'node',
    // Los servidores de CI son más lentos: con los 5 s por defecto fallaban pruebas correctas.
    testTimeout: 30_000,
    setupFiles: ['./src/configuracion-pruebas.ts'],
  },
})
