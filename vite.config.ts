import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three', '@react-three/fiber', '@react-three/drei'],
          charts: ['recharts'],
          motion: ['framer-motion', 'gsap'],
          pdf: ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Lokal API (npm run dev:api) — Netlify’da esa bir xil domendagi funksiyalar
    proxy: {
      '/api': { target: 'http://localhost:8788', changeOrigin: false, xfwd: true },
      '/media': { target: 'http://localhost:8788', changeOrigin: false, xfwd: true },
    },
  },
  preview: {
    proxy: {
      '/api': { target: 'http://localhost:8788', changeOrigin: false, xfwd: true },
      '/media': { target: 'http://localhost:8788', changeOrigin: false, xfwd: true },
    },
  },
})
