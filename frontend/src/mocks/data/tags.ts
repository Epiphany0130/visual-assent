import type { TagCategory } from '@/api/types'

/** 与真实 `/picture/tag_category` 响应保持一致的标签与分类。 */
export const mockTags: TagCategory = {
  tagList: ['自然', '城市', '建筑', '夜景', '动物', '人物', '交通', '静物', '室内'],
  categoryList: ['模板', '电商', '表情包', '素材', '海报']
}
