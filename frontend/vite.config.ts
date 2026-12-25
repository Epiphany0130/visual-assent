import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // 子路径部署时用 VITE_BASE=/visual-assets/ 构建；开发/根路径保持 /。
    base: env.VITE_BASE || '/',
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': { target: env.LUMEN_API_PROXY_TARGET || 'http://localhost:8123', changeOrigin: true, ws: true }
      }
    }
  }
})
