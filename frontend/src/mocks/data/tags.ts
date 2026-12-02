import type { TagCategory } from '@/api/types'

/** 与真实 `/picture/tag_category` 响应保持一致的标签与分类。 */
export const mockTags: TagCategory = {
  tagList: ['热门', '搞笑', '生活', '高清', '艺术', '校园', '背景', '简历', '创意'],
  categoryList: ['模板', '电商', '表情包', '素材', '海报']
}
