import type { PictureVO } from '@/api/types'
import { mockTags } from './tags'
import { mockUsers, toUserVO } from './users'

/** 暖橙、青柠、冷灰为主的确定性配色。 */
const PALETTE = [
  { name: '暖橙', hex: '#E8894A' },
  { name: '青柠', hex: '#C8FF2E' },
  { name: '冷灰', hex: '#9A958C' },
  { name: '铁锈', hex: '#B8532A' },
  { name: '炭黑', hex: '#24272D' },
  { name: '骨白', hex: '#ECE6DC' }
] as const

const SCENES = [
  '黄昏天台',
  '雨后街角',
  '霓虹招牌',
  '山脊公路',
  '旧书店',
  '玻璃幕墙',
  '海边公路',
  '城市夜航',
  '极简几何',
  '清晨咖啡馆'
]

const EDITIONS = ['暖调', '青柠', '冷灰', '夜色']

const DIMENSIONS: Array<[number, number]> = [
  [1600, 1000],
  [1440, 1080],
  [1200, 900],
  [1080, 1350],
  [1920, 1080],
  [900, 1200]
]

const OCR_TEXT = ['LUMEN', 'VISUAL ASSETS', 'DESIGN', 'STUDIO', 'ARCHIVE']

const AI_SCENE = ['城市建筑', '自然风景', '抽象色块', '室内空间', '平面排版']

/** 后 8 张进入团队/私有空间，其余留在公共图库。 */
const SPACE_BY_INDEX = new Map<number, string>([
  [32, 's01'],
  [33, 's02'],
  [34, 's03'],
  [35, 's04'],
  [36, 's05'],
  [37, 's06'],
  [38, 's07'],
  [39, 's08']
])

function buildPicture(index: number): PictureVO {
  const color = PALETTE[index % PALETTE.length]
  const [picWidth, picHeight] = DIMENSIONS[index % DIMENSIONS.length]
  const owner = mockUsers[index % mockUsers.length]
  const category = mockTags.categoryList[index % mockTags.categoryList.length]
  const name = `${SCENES[index % SCENES.length]} · ${EDITIONS[Math.floor(index / SCENES.length)]}`
  const tags = [
    mockTags.tagList[index % mockTags.tagList.length],
    mockTags.tagList[(index + 3) % mockTags.tagList.length],
    mockTags.tagList[(index + 6) % mockTags.tagList.length]
  ]
  const createTime = new Date(
    Date.UTC(2026, 0, 1, 9, 0, 0) + (39 - index) * 60 * 60 * 1000
  ).toISOString()
  const fileNumber = String((index % 12) + 1).padStart(2, '0')

  return {
    id: `p${String(index + 1).padStart(2, '0')}`,
    url: `/mock/pictures/p${fileNumber}.jpg`,
    name,
    introduction: `以${color.name}为主色的${category}场景，用于 LUMEN 首页与图库演示。`,
    tags,
    category,
    picSize: 420_000 + index * 13_777,
    picWidth,
    picHeight,
    picScale: Number((picWidth / picHeight).toFixed(2)),
    picFormat: 'jpg',
    userId: owner.id,
    thumbnailUrl: `/mock/pictures/p${fileNumber}.jpg`,
    ocrResult: JSON.stringify({
      text: `${OCR_TEXT[index % OCR_TEXT.length]} / ${name}`,
      confidence: 82 + (index % 14)
    }),
    dominantColor: color.name,
    dominantColorHex: color.hex,
    colorInfo: JSON.stringify({ name: color.name, hex: color.hex }),
    aiAnalysis: JSON.stringify({
      scene: AI_SCENE[index % AI_SCENE.length],
      palette: color.name,
      tags
    }),
    // 每 5 张留 1 张待审核；其中 p11 模拟被 AI 标记为需人工复核。
    reviewStatus: index % 5 === 0 ? 0 : 1,
    reviewMessage:
      index === 10 ? 'AI 审核标记：疑似包含政治敏感内容（politics）' : undefined,
    spaceId: SPACE_BY_INDEX.get(index),
    createTime,
    editTime: createTime,
    updateTime: createTime,
    user: toUserVO(owner),
    permissionList: []
  }
}

/** 40 条确定性图片数据；URL 在 p01.jpg - p12.jpg 之间循环。 */
export const mockPictures: PictureVO[] = Array.from({ length: 40 }, (_, index) =>
  buildPicture(index)
)
