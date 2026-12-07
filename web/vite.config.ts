import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Account server (server/): `npm --prefix ../server run dev` listens on :8080.
  server: { proxy: { '/api': 'http://localhost:8080' } },
})
