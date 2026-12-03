import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './styles/tokens.css'
import './styles/base.scss'
import './styles/admin.scss'
import App from './App.vue'
import { setUnauthorizedHandler } from './api/client'
import { startMockWorker } from './mocks/browser'
import { createAppRouter } from './router'
import { authGuard } from './router/guards'
import { useUserStore } from './stores/user'

async function bootstrap(): Promise<void> {
  if (import.meta.env.VITE_USE_MOCK === 'true') {
    await startMockWorker()
  }

  const app = createApp(App)
  const pinia = createPinia()
  const router = createAppRouter()
  // 先注册守卫再安装 router，确保首次导航也经过会话恢复与鉴权。
  router.beforeEach(authGuard)
  app.use(pinia)
  app.use(router)

  // 非会话恢复请求收到 40100 时：清空本地用户并带回跳地址去登录页。
  // 会话恢复请求带 skipAuthRedirect，不会触发这里；已在登录页时不再重复跳转。
  let redirecting = false
  setUnauthorizedHandler(() => {
    useUserStore(pinia).clear()
    const current = router.currentRoute.value
    if (redirecting || current.path === '/login') return
    redirecting = true
    router
      .replace({ path: '/login', query: { redirect: current.fullPath } })
      .catch(() => {})
      .finally(() => {
        redirecting = false
      })
  })

  app.mount('#app')
}

void bootstrap()
