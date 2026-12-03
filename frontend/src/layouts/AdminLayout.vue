<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import AccountMenu from '@/components/business/AccountMenu.vue'
import SessionErrorBanner from '@/components/business/SessionErrorBanner.vue'

const route = useRoute()

const navItems = [
  { name: 'admin-users', label: '用户管理', test: 'admin-nav-users' },
  { name: 'admin-pictures', label: '图片管理', test: 'admin-nav-pictures' },
  { name: 'admin-spaces', label: '空间管理', test: 'admin-nav-spaces' },
  { name: 'admin-transfers', label: '流转审批', test: 'admin-nav-transfers' },
  { name: 'admin-logs', label: '操作日志', test: 'admin-nav-logs' },
  { name: 'admin-analyze', label: '全站分析', test: 'admin-nav-analyze' }
] as const

const breadcrumb = computed(() => {
  const title = route.meta.title
  return title && title !== '后台' ? `后台 / ${title}` : '后台'
})
</script>

<template>
  <div class="admin-layout">
    <aside class="admin-sidebar">
      <RouterLink
        class="admin-sidebar__brand"
        to="/"
      >
        LUMEN <span>ADMIN</span>
      </RouterLink>

      <div class="admin-sidebar__account">
        <AccountMenu />
      </div>

      <nav
        class="admin-sidebar__nav"
        aria-label="管理后台导航"
      >
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          class="admin-sidebar__link"
          :data-test="item.test"
          :to="{ name: item.name }"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <RouterLink
        class="admin-sidebar__back"
        to="/"
      >
        ← 返回前台
      </RouterLink>
    </aside>

    <main class="admin-main">
      <nav
        class="admin-breadcrumb"
        data-test="admin-breadcrumb"
        aria-label="面包屑"
      >
        {{ breadcrumb }}
      </nav>
      <SessionErrorBanner />
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
.admin-layout {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  min-height: 100vh;
}

.admin-sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 22px;
  align-self: start;
  height: 100vh;
  padding: 28px 20px;
  overflow-y: auto;
  background: var(--charcoal);
  border-right: 1px solid var(--ash);
}

.admin-sidebar__brand {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: var(--bone);
}

.admin-sidebar__brand span {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 0.26em;
  color: var(--dusk);
}

.admin-sidebar__account {
  display: flex;
}

.admin-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.admin-sidebar__link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  font-size: 14px;
  color: var(--haze);
  border-radius: 6px;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.admin-sidebar__link:hover {
  color: var(--bone);
  background: var(--ash);
}

.admin-sidebar__link.router-link-active {
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 10%, transparent);
}

.admin-sidebar__back {
  margin-top: auto;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.12em;
  color: var(--haze);
}

.admin-sidebar__back:hover {
  color: var(--bone);
}

.admin-main {
  min-width: 0;
  padding: clamp(28px, 4vw, 56px) clamp(20px, 4vw, 56px);
}

.admin-breadcrumb {
  margin-bottom: 20px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--dusk);
}

.admin-main :deep(.session-error) {
  margin-bottom: 20px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--dusk) 40%, transparent);
  border-radius: 8px;
}

@media (max-width: 760px) {
  .admin-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .admin-sidebar {
    position: static;
    height: auto;
    gap: 16px;
    padding: 18px 20px;
    border-right: 0;
    border-bottom: 1px solid var(--ash);
  }

  .admin-sidebar__nav {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .admin-sidebar__link {
    padding: 7px 10px;
    font-size: 12px;
  }

  .admin-sidebar__back {
    display: none;
  }
}
</style>
