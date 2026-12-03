import type { AiTaskLogVO } from '@/api/types'

/** 管理后台 AI 生图日志种子数据；生成/保存/放弃会同步更新这里。 */
export const mockAiTasks: AiTaskLogVO[] = [
  {
    id: 'ai001',
    userId: 'u01',
    originalPrompt: '黄昏天台上的霓虹招牌，暖橙与青柠对比，电影感光线。',
    optimizedPrompt: '黄昏天台上的霓虹招牌，暖橙与青柠对比，电影感光线，胶片质感。',
    status: 2,
    imageUrl: '/mock/pictures/p01.jpg',
    pictureId: 'p01',
    costTime: 48200,
    createTime: '2026-12-02T09:15:00.000Z',
    updateTime: '2026-12-02T09:16:00.000Z'
  },
  {
    id: 'ai002',
    userId: 'u02',
    originalPrompt: '山间晨雾与松林，冷色调，空灵氛围。',
    optimizedPrompt: '山间晨雾与松林，冷色调，空灵氛围，清晨逆光，广角构图。',
    status: 2,
    imageUrl: '/mock/pictures/p04.jpg',
    costTime: 51300,
    createTime: '2026-12-02T10:02:00.000Z',
    updateTime: '2026-12-02T10:03:00.000Z'
  },
  {
    id: 'ai003',
    userId: 'u01',
    originalPrompt: '未来城市天际线，霓虹蓝紫。',
    status: 1,
    costTime: undefined,
    createTime: '2026-12-02T11:20:00.000Z',
    updateTime: '2026-12-02T11:20:00.000Z'
  },
  {
    id: 'ai004',
    userId: 'u02',
    originalPrompt: '复古海报排版，暖色纸张纹理。',
    status: 3,
    errorMsg: '模型超时，请稍后重试',
    costTime: 300000,
    createTime: '2026-12-02T12:05:00.000Z',
    updateTime: '2026-12-02T12:10:00.000Z'
  },
  {
    id: 'ai005',
    userId: 'u03',
    originalPrompt: '一张过度拥挤的票根收藏图，暗色调。',
    status: 4,
    costTime: 46600,
    createTime: '2026-12-02T13:40:00.000Z',
    updateTime: '2026-12-02T13:41:00.000Z'
  }
]
