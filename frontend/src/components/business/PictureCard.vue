<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { PictureVO } from '@/api/types'
import AppCover from '@/components/base/AppCover.vue'

defineProps<{ picture: PictureVO; matchNote?: string }>()
</script>

<template>
  <article
    class="picture-card"
    data-test="picture-card"
  >
    <RouterLink
      class="picture-card__link"
      :to="{ name: 'picture', params: { id: picture.id } }"
      :aria-label="`查看图片：${picture.name}`"
    >
      <AppCover
        :src="picture.thumbnailUrl || picture.url"
        :alt="picture.name"
        ratio="4 / 3"
      >
        <template #fallback>
          <span class="picture-card__fallback">{{ picture.name }}</span>
        </template>
      </AppCover>

      <div class="picture-card__body">
        <h3 class="picture-card__name">
          {{ picture.name }}
        </h3>
        <p
          v-if="picture.category"
          class="picture-card__category"
        >
          {{ picture.category }}
        </p>
        <p
          v-if="matchNote"
          class="picture-card__category"
        >
          {{ matchNote }}
        </p>
        <ul
          v-if="picture.tags?.length"
          class="picture-card__tags"
        >
          <li
            v-for="tag in picture.tags"
            :key="tag"
            class="picture-card__tag"
          >
            #{{ tag }}
          </li>
        </ul>
      </div>
    </RouterLink>
  </article>
</template>

<style scoped lang="scss">
.picture-card {
  overflow: hidden;
  background: var(--charcoal);
  border: 1px solid var(--ash);
  border-radius: var(--radius-card);
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;
}

.picture-card:hover {
  border-color: var(--dusk);
  transform: translateY(-2px);
}

.picture-card__link {
  display: block;
  height: 100%;
}

.picture-card__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px 18px;
}

.picture-card__name {
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0.02em;
  color: var(--bone);
}

.picture-card__category {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--dusk);
}

.picture-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.picture-card__tag {
  padding: 2px 8px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--haze);
  border: 1px solid var(--ash);
  border-radius: var(--radius-pill);
}

.picture-card__fallback {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  color: var(--haze);
}

@media (prefers-reduced-motion: reduce) {
  .picture-card {
    transition: none;
  }

  .picture-card:hover {
    transform: none;
  }
}
</style>
