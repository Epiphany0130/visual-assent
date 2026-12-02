<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="status-page">
    <p class="eyebrow">
      403 · FORBIDDEN
    </p>
    <h1 class="status-page__title">
      无权访问
    </h1>
    <p class="status-page__text">
      当前账号没有访问这个页面的权限，请使用有权限的账号登录。
    </p>
    <RouterLink
      class="status-page__action"
      :to="{ name: 'gallery' }"
    >
      返回图库
    </RouterLink>
  </section>
</template>

<style scoped lang="scss">
.status-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  align-items: flex-start;
  justify-content: center;
  min-height: 100vh;
  padding: clamp(32px, 8vw, 120px);
  background: var(--night);
}

.status-page__title {
  font-family: var(--font-display);
  font-size: clamp(48px, 9vw, 120px);
  font-weight: 800;
  line-height: 0.95;
  letter-spacing: 0.01em;
  text-transform: uppercase;
  color: var(--bone);
}

.status-page__text {
  max-width: 44ch;
  font-size: 15px;
  line-height: 1.6;
  color: var(--haze);
}

.status-page__action {
  margin-top: 8px;
  padding: 12px 22px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--night);
  background: var(--volt);
  border-radius: var(--radius-pill);
  transition: background-color 0.2s ease;
}

.status-page__action:hover {
  background: var(--bone);
}
</style>
