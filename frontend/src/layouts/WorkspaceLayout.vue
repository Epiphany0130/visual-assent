<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import AccountMenu from '@/components/business/AccountMenu.vue'
import SessionErrorBanner from '@/components/business/SessionErrorBanner.vue'
</script>

<template>
  <div class="workspace-layout">
    <aside class="workspace-sidebar">
      <RouterLink
        class="workspace-sidebar__brand"
        to="/"
      >
        LUMEN
      </RouterLink>

      <div class="workspace-sidebar__account">
        <AccountMenu />
      </div>

      <nav
        class="workspace-sidebar__nav"
        aria-label="工作台导航"
      >
        <RouterLink
          class="workspace-sidebar__link"
          to="/spaces"
        >
          我的空间
        </RouterLink>
        <RouterLink
          class="workspace-sidebar__link"
          to="/gallery"
        >
          图库
        </RouterLink>
        <RouterLink
          class="workspace-sidebar__link"
          to="/ai"
        >
          AI 生图
        </RouterLink>
        <RouterLink class="workspace-sidebar__link" to="/credits">
          积分与充值
        </RouterLink>
      </nav>
    </aside>

    <main class="workspace-main">
      <SessionErrorBanner />
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
.workspace-layout {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  min-height: 100vh;
}

.workspace-sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
  align-self: start;
  height: 100vh;
  padding: 28px 20px;
  overflow-y: auto;
  background: var(--charcoal);
  border-right: 1px solid var(--ash);
}

.workspace-sidebar__brand {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--bone);
}

.workspace-sidebar__account {
  display: flex;
}

.workspace-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.workspace-sidebar__link {
  padding: 10px 12px;
  font-size: 14px;
  color: var(--haze);
  border-radius: 6px;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.workspace-sidebar__link:hover {
  color: var(--bone);
  background: var(--ash);
}

.workspace-sidebar__link.router-link-active {
  color: var(--volt);
  background: color-mix(in srgb, var(--volt) 10%, transparent);
}

.workspace-main {
  min-width: 0;
  padding: clamp(28px, 4vw, 56px) clamp(20px, 4vw, 56px);
}

/* 工作台内嵌提示条：与主内容同一内边距层级，不再重复页面级左右留白。 */
.workspace-main :deep(.session-error) {
  margin-bottom: 20px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--dusk) 40%, transparent);
  border-radius: 8px;
}

/* 账户菜单在左侧栏内，面板改为左对齐，避免右对齐后溢出视口被裁切。 */
.admin-sidebar__account :deep(.account-menu__panel),
.workspace-sidebar__account :deep(.account-menu__panel) {
  right: auto;
  left: 0;
}

@media (max-width: 760px) {
  .workspace-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .workspace-sidebar {
    position: static;
    height: auto;
    gap: 16px;
    padding: 18px 20px;
    border-right: 0;
    border-bottom: 1px solid var(--ash);
  }

  .workspace-sidebar__nav {
    flex-direction: row;
    flex-wrap: wrap;
  }
}
</style>
