import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The browser only ever talks to this dev server. It forwards /api and the live-update
// connection (/hubs, a WebSocket) to the ASP.NET Core server, so the login cookie works for both.
const API = process.env.VITE_API_TARGET ?? 'http://localhost:5080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API, changeOrigin: false },
      '/hubs': { target: API, changeOrigin: false, ws: true },
    },
  },
})
