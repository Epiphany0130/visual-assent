<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import AccountMenu from '@/components/business/AccountMenu.vue'
import SessionErrorBanner from '@/components/business/SessionErrorBanner.vue'
import { useUserStore } from '@/stores/user'

const route = useRoute()
const store = useUserStore()

/** 首页等沉浸式页面把整屏交给内容，布局不渲染自己的 header / footer。 */
const immersive = computed(() => route.meta.immersive === true)
</script>

<template>
  <div
    class="public-layout"
    :class="{ 'public-layout--immersive': immersive }"
  >
    <header
      v-if="!immersive"
      class="public-header"
    >
      <RouterLink
        class="public-header__brand"
        to="/"
      >
        LUMEN
      </RouterLink>
      <nav
        class="public-header__nav"
        aria-label="主导航"
      >
        <RouterLink
          class="public-header__link"
          to="/gallery"
        >
          图库
        </RouterLink>
        <RouterLink
          class="public-header__link"
          to="/curation"
        >
          策展台
        </RouterLink>
        <RouterLink
          v-if="store.isLoggedIn"
          class="public-header__link"
          to="/spaces"
        >
          我的空间
        </RouterLink>
      </nav>
      <AccountMenu />
    </header>

    <SessionErrorBanner :class="{ 'public-session-error--immersive': immersive }" />

    <main class="public-main">
      <RouterView />
    </main>

    <footer
      v-if="!immersive"
      class="public-footer"
    >
      <p>© 2026 LUMEN · 原型演示，非生产环境</p>
    </footer>
  </div>
</template>

<style scoped lang="scss">
.public-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.public-layout--immersive {
  min-height: 100vh;
}

.public-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: center;
  padding: 14px clamp(20px, 5vw, 72px);
  background: color-mix(in srgb, var(--night) 88%, transparent);
  border-bottom: 1px solid var(--ash);
  backdrop-filter: blur(14px);
}

.public-header__brand {
  margin-right: auto;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--bone);
}

.public-header__nav {
  display: flex;
  gap: 20px;
  align-items: center;
}

.public-header__link {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--haze);
  transition: color 0.2s ease;
}

.public-header__link:hover,
.public-header__link.router-link-active {
  color: var(--volt);
}

.public-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: clamp(28px, 4vw, 56px) clamp(20px, 5vw, 72px);
}

/* 沉浸式首页的 header 是 fixed，提示条下移避免被盖住。 */
.public-session-error--immersive {
  margin-top: 64px;
}

.public-layout--immersive .public-main {
  padding: 0;
}

.public-footer {
  padding: 20px clamp(20px, 5vw, 72px) 28px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--haze);
  border-top: 1px solid var(--ash);
}

@media (max-width: 560px) {
  .public-header {
    gap: 12px;
  }

  .public-header__brand {
    font-size: 22px;
  }

  .public-header__nav {
    gap: 12px;
  }

  .public-session-error--immersive {
    margin-top: 56px;
  }
}
</style>
