import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // amazon-cognito-identity-js (via its `buffer` dependency) references
  // the Node.js `global` object, which does not exist in browsers — without
  // this the whole app crashes at startup with
  // "Uncaught ReferenceError: global is not defined" (black screen).
  // Map it to the standard `globalThis` at build time.
  define: {
    global: 'globalThis',
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
